"""Resumes that came from PDF or Word: their fields, and how extracted lines are sorted into them."""

import re
from collections import Counter

from pydantic import BaseModel, Field

SECTIONS = {
    "summary", "professional summary", "profile", "overview", "professional overview", "objective", "about", "about me",
    "experience", "work experience", "professional experience", "employment", "employment history", "work history",
    "education", "skills", "technical skills", "core skills", "key skills", "core competencies", "competencies",
    "expertise", "projects", "personal projects", "selected projects", "certifications", "certificates",
    "licenses and certifications", "awards", "honors", "honors and awards", "achievements", "publications", "languages",
    "volunteering", "volunteer experience", "leadership", "interests", "activities", "extracurricular activities",
    "courses", "training", "references", "additional information",
}
WITH_ENTRIES = re.compile(r"experience|employment|work history|education|projects|volunteer|leadership|activities", re.I)
MONTH = r"(?:jan|feb|mar|apr|may|jun|jul|aug|sep|sept|oct|nov|dec)[a-z]*\.?"
POINT = rf"(?:{MONTH}\s+\d{{4}}|\d{{1,2}}/\d{{4}}|(?:19|20)\d{{2}})"
DATES = re.compile(rf"\(?({POINT}(?:\s*(?:-|–|—|to)\s*(?:{POINT}|present|current|now))?)\)?\s*$", re.I)
CONTACT = re.compile(r"@|https?://|www\.|linkedin|github|\+?\d[\d\s().-]{7,}\d", re.I)


class Entry(BaseModel):
    heading: str = Field("", max_length=500)
    subheading: str = Field("", max_length=500)
    location: str = Field("", max_length=200)
    dates: str = Field("", max_length=100)
    bullets: list[str] = Field(default=[], max_length=60)


class Section(BaseModel):
    title: str = Field(max_length=200)
    lines: list[str] = Field(default=[], max_length=100)
    entries: list[Entry] = Field(default=[], max_length=60)


class ResumeFields(BaseModel):
    name: str = Field("", max_length=200)
    headline: str = Field("", max_length=500)
    contact: list[str] = Field(default=[], max_length=20)
    sections: list[Section] = Field(default=[], max_length=30)

    def lines(self) -> list[str]:
        """Every line in reading order. Exports must contain exactly these words."""
        out = [self.name, self.headline, *self.contact]
        for section in self.sections:
            out += [section.title, *section.lines]
            for entry in section.entries:
                out += [entry.heading, entry.dates, entry.subheading, entry.location, *entry.bullets]
        return [line for line in out if line.strip()]

    def pieces(self) -> list[tuple[str, str, str, str]]:
        """(id, section, kind, text) of everything that can be reworded. Names, employers and dates never are."""
        out = [("headline", "Headline", "text", self.headline)] if self.headline else []
        for i, section in enumerate(self.sections):
            out += [(f"s{i}.l{k}", section.title, "text", line) for k, line in enumerate(section.lines)]
            for j, entry in enumerate(section.entries):
                out += [(f"s{i}.e{j}.b{k}", section.title, "bullet", b) for k, b in enumerate(entry.bullets)]
        return [piece for piece in out if piece[3].strip()]

    def apply(self, changes: dict[str, str]) -> "ResumeFields":
        new = self.model_copy(deep=True)
        for piece_id, text in changes.items():
            if piece_id == "headline":
                new.headline = text
                continue
            where = [int(n) for n in re.findall(r"\d+", piece_id)]
            if ".e" in piece_id:
                new.sections[where[0]].entries[where[1]].bullets[where[2]] = text
            else:
                new.sections[where[0]].lines[where[1]] = text
        return new


def words(text: str) -> Counter[str]:
    return Counter(re.findall(r"[^\W_]+", text.lower()))


def compare(extracted: list[dict], fields: ResumeFields) -> tuple[list[str], list[str]]:
    """(lines of the file that were left out, words that weren't in the file)."""
    placed, found = words(" ".join(fields.lines())), words(" ".join(line["text"] for line in extracted))
    missing = found - placed
    left_out = [line["text"] for line in extracted if words(line["text"]) & missing]
    return left_out, sorted((placed - found).elements())


def _is_heading(line: dict) -> bool:
    text = line["text"].strip().rstrip(":")
    if text.lower().replace("&", "and") in SECTIONS:
        return True
    letters = re.sub(r"[^A-Za-z ]", "", text)
    return line["style"] == "heading" and any(word in SECTIONS for word in letters.lower().split())


def _entry_header(entry: Entry, text: str) -> None:
    dates = DATES.search(text)
    if dates and not entry.dates:
        entry.dates = dates[1].strip()
        text = text[:dates.start()].rstrip(" ,|–—-\t(")
    if not text:
        return
    if not entry.heading:
        entry.heading = text
    elif not entry.subheading:
        entry.subheading = text
    elif not entry.location and len(text) < 60:
        entry.location = text
    else:
        entry.bullets.append(text)


def sort_lines(extracted: list[dict]) -> ResumeFields:
    """Sorts lines by layout clues alone. The person checks the result, so it aims to place every line somewhere."""
    fields = ResumeFields()
    section: Section | None = None
    previous = ""
    for line in extracted:
        text, style = line["text"].strip(), line["style"]
        if (section is not None or fields.name) and _is_heading(line):
            section = Section(title=text)
            fields.sections.append(section)
            previous = "heading"
        elif section is None:
            if not fields.name:
                fields.name = text
            elif CONTACT.search(text):
                fields.contact += [part.strip() for part in re.split(r"\s*[|•·]\s*|\s{2,}", text) if part.strip()]
            else:
                fields.headline = f"{fields.headline} {text}".strip()
        elif WITH_ENTRIES.search(section.title):
            entry = section.entries[-1] if section.entries else None
            wrapped = entry and previous == "bullet" and style == "text" and not DATES.search(text) and (
                not text[0].isupper() or len(entry.bullets[-1]) > 75 and not entry.bullets[-1].endswith("."))
            if style == "bullet":
                if entry is None:
                    section.lines.append(text)
                    previous = "line"
                else:
                    entry.bullets.append(text)
                    previous = "bullet"
            elif wrapped:
                entry.bullets[-1] += " " + text
            else:
                if entry is None or previous == "bullet" or (entry.dates and DATES.search(text)):
                    entry = Entry()
                    section.entries.append(entry)
                _entry_header(entry, text)
                previous = "header"
        else:
            # A summary is one paragraph, and "Languages: ..." starts a new skills line.
            wrapped = previous == "line" and style == "text" and not re.match(r"[^:]{1,40}:", text)
            if wrapped and len(section.lines[-1]) > 60:
                section.lines[-1] += " " + text
            else:
                section.lines.append(text)
            previous = "line"
    return fields
