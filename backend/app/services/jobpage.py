"""Reads a job posting from its link. The link is untrusted, so it can only reach public websites."""

import ipaddress
import json
import re
import socket
from collections.abc import Callable
from html import unescape
from urllib.parse import urljoin, urlparse

import httpx
from bs4 import BeautifulSoup
from pydantic import BaseModel

from app.core.errors import Invalid

PASTE = "We couldn't read that page. Paste the job text instead."
HEADERS = {"User-Agent": "ResumeForge/0.2", "Accept-Language": "en", "Accept": "text/html,application/json"}
# These need a full browser or don't allow scraping.
PASTE_ONLY = ("linkedin.com", "workday.com", "myworkdayjobs.com", "smartrecruiters.com", "icims.com", "taleo.net",
              "indeed.com", "glassdoor.com", "naukri.com")
MAX_BYTES = 3 * 1024 * 1024
MAX_REDIRECTS = 4


class JobPage(BaseModel):
    title: str = ""
    company: str = ""
    location: str = ""
    description: str = ""
    apply_url: str


def _resolve(host: str) -> list[str]:
    return [info[4][0] for info in socket.getaddrinfo(host, None, type=socket.SOCK_STREAM)]


def _is_public(address: str) -> bool:
    ip = ipaddress.ip_address(address.split("%")[0])
    if ip.version == 6:
        if ip.ipv4_mapped:
            ip = ip.ipv4_mapped
        elif ip in ipaddress.ip_network("64:ff9b::/96") or ip.sixtofour or ip.teredo:
            return False  # these carry an IPv4 address that could be private
    return ip.is_global and not ip.is_multicast


class PageReader:
    def __init__(self, transport: httpx.BaseTransport | None = None,
                 resolve: Callable[[str], list[str]] = _resolve):
        self.http = httpx.Client(transport=transport, timeout=10, headers=HEADERS, trust_env=False)
        self.resolve = resolve

    def get(self, url: str) -> str:
        """Fetches a page, checking every address on the way, including after each redirect."""
        for _ in range(MAX_REDIRECTS + 1):
            parts = urlparse(url)
            host = parts.hostname or ""
            try:
                port = parts.port
                addresses = self.resolve(host) if host else []
            except (OSError, ValueError) as error:
                raise Invalid(PASTE) from error
            if (parts.scheme not in {"http", "https"} or port not in {None, 80, 443} or parts.username
                    or not addresses or not all(map(_is_public, addresses))):
                raise Invalid(PASTE)
            # Connect to the address that was checked, so the name can't point somewhere else a moment later.
            target = httpx.URL(url).copy_with(host=addresses[0], fragment=None)
            try:
                with self.http.stream("GET", target, headers={"Host": parts.netloc},
                                      extensions={"sni_hostname": host}) as response:
                    if response.is_redirect:
                        url = urljoin(url, response.headers.get("location", ""))
                        continue
                    if response.is_error:
                        raise Invalid(PASTE)
                    data = b""
                    for chunk in response.iter_bytes():
                        data += chunk
                        if len(data) > MAX_BYTES:
                            raise Invalid(PASTE)
                    return data.decode(response.charset_encoding or "utf-8", "replace")
            except (httpx.HTTPError, LookupError) as error:
                raise Invalid(PASTE) from error
        raise Invalid(PASTE)

    def read(self, url: str) -> JobPage:
        host = (urlparse(url).hostname or "").lower()
        if any(host == site or host.endswith("." + site) for site in PASTE_ONLY):
            raise Invalid(PASTE)
        page = self._greenhouse(url) or self._lever(url) or self._page(url)
        if len(page.description) < 200:
            raise Invalid(PASTE)
        for field, limit in {"title": 200, "company": 200, "location": 200, "description": 50_000}.items():
            setattr(page, field, getattr(page, field)[:limit])
        return page

    def _greenhouse(self, url: str) -> JobPage | None:
        found = re.match(r"https?://(?:job-)?boards(?:\.eu)?\.greenhouse\.io/([\w-]+)/jobs/(\d+)", url)
        if not found:
            return None
        data = _json(self.get(f"https://boards-api.greenhouse.io/v1/boards/{found[1]}/jobs/{found[2]}"))
        return JobPage(title=data.get("title") or "", company=data.get("company_name") or found[1],
                       location=(data.get("location") or {}).get("name") or "",
                       description=_text(unescape(data.get("content") or "")), apply_url=url)

    def _lever(self, url: str) -> JobPage | None:
        found = re.match(r"https?://jobs(\.eu)?\.lever\.co/([\w-]+)/([\w-]+)", url)
        if not found:
            return None
        data = _json(self.get(f"https://api{found[1] or ''}.lever.co/v0/postings/{found[2]}/{found[3]}"))
        lists = [f"{item.get('text', '')}\n{_text(item.get('content', ''))}" for item in data.get("lists") or []]
        return JobPage(title=data.get("text") or "", company=found[2],
                       location=(data.get("categories") or {}).get("location") or "",
                       description="\n\n".join([data.get("descriptionPlain") or "", *lists]).strip(), apply_url=url)

    def _page(self, url: str) -> JobPage:
        html = self.get(url)
        return _structured(html, url) or JobPage(
            apply_url=url, **{k: v or "" for k, v in extract_text_from_html(html).items()})


def _json(text: str) -> dict:
    try:
        data = json.loads(text)
    except ValueError as error:
        raise Invalid(PASTE) from error
    if not isinstance(data, dict):
        raise Invalid(PASTE)
    return data


def _text(html: str) -> str:
    return re.sub(r"\n{3,}", "\n\n", BeautifulSoup(html, "html.parser").get_text("\n", strip=True))


def _structured(html: str, url: str) -> JobPage | None:
    """Most job sites describe the posting for search engines as a JobPosting record."""
    for script in BeautifulSoup(html, "html.parser").find_all("script", type="application/ld+json"):
        try:
            data = json.loads(script.string or "")
        except ValueError:
            continue
        items = data if isinstance(data, list) else data.get("@graph", [data]) if isinstance(data, dict) else []
        for item in items:
            if isinstance(item, dict) and item.get("@type") == "JobPosting" and isinstance(item.get("description"), str):
                company, place = item.get("hiringOrganization"), item.get("jobLocation")
                place = place[0] if isinstance(place, list) and place else place
                address = place.get("address") if isinstance(place, dict) else None
                parts = [address.get(k) for k in ("addressLocality", "addressRegion", "addressCountry")] \
                    if isinstance(address, dict) else []
                return JobPage(title=str(item.get("title") or ""), apply_url=url,
                               company=str(company.get("name") or "") if isinstance(company, dict) else str(company or ""),
                               location=", ".join(p for p in parts if isinstance(p, str)),
                               description=_text(unescape(item["description"])))
    return None


def extract_text_from_html(html: str) -> dict:
    """Parse HTML and extract job posting fields using heuristics."""
    soup = BeautifulSoup(html, "html.parser")

    # Remove noise: scripts, styles, nav, footer, header
    for tag in soup(["script", "style", "nav", "footer", "header", "aside"]):
        tag.decompose()

    title = _extract_title(soup)
    company = _extract_company(soup)
    location = _extract_location(soup)
    description = _extract_description(soup)

    return {
        "title": title,
        "company": company,
        "location": location,
        "description": description,
    }


def _extract_title(soup: BeautifulSoup) -> str | None:
    # Try common job title selectors
    selectors = [
        {"attrs": {"class": re.compile(r"job.?title|position.?title", re.I)}},
        {"attrs": {"itemprop": "title"}},
        {"attrs": {"data-testid": re.compile(r"job.?title", re.I)}},
    ]
    for sel in selectors:
        tag = soup.find(["h1", "h2", "span", "div"], **sel)
        if tag:
            return tag.get_text(strip=True)

    # Fallback: first <h1>
    h1 = soup.find("h1")
    return h1.get_text(strip=True) if h1 else None


def _extract_company(soup: BeautifulSoup) -> str | None:
    selectors = [
        {"attrs": {"class": re.compile(r"company.?name|employer", re.I)}},
        {"attrs": {"itemprop": "hiringOrganization"}},
        {"attrs": {"data-testid": re.compile(r"company", re.I)}},
    ]
    for sel in selectors:
        tag = soup.find(["span", "div", "a"], **sel)
        if tag:
            return tag.get_text(strip=True)
    return None


def _extract_location(soup: BeautifulSoup) -> str | None:
    selectors = [
        {"attrs": {"class": re.compile(r"location|job.?location", re.I)}},
        {"attrs": {"itemprop": "jobLocation"}},
        {"attrs": {"data-testid": re.compile(r"location", re.I)}},
    ]
    for sel in selectors:
        tag = soup.find(["span", "div"], **sel)
        if tag:
            return tag.get_text(strip=True)
    return None


def _extract_description(soup: BeautifulSoup) -> str:
    # Try common job description containers
    selectors = [
        {"attrs": {"class": re.compile(r"job.?description|description|job.?details|job.?body", re.I)}},
        {"attrs": {"itemprop": "description"}},
        {"attrs": {"id": re.compile(r"job.?description|job.?details", re.I)}},
    ]
    for sel in selectors:
        tag = soup.find(["div", "section", "article"], **sel)
        if tag and len(tag.get_text(strip=True)) > 200:
            return tag.get_text(separator="\n", strip=True)

    # Fallback: largest text block on the page
    candidates = soup.find_all(["div", "section", "article"])
    if candidates:
        best = max(candidates, key=lambda t: len(t.get_text(strip=True)))
        text = best.get_text(separator="\n", strip=True)
        if len(text) > 200:
            return text

    return soup.get_text(separator="\n", strip=True)
