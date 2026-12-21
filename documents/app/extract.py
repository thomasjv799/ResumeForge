"""Reads text out of uploaded resumes. Files are untrusted: nothing in them is ever run."""

import io
import re
import zipfile
from typing import Literal

from docx import Document
from docx.table import Table
from docx.text.paragraph import Paragraph
from pydantic import BaseModel
from pypdf import PdfReader

MAX_PAGES = 15
MAX_TEXT = 100_000
MAX_UNZIPPED = 20 * 1024 * 1024
MIN_TEXT = 40
BULLET = re.compile(r"^\s*[•‣▪●◦∙·*–—\-\uf0b7\u2043]\s+")


class Unreadable(Exception):
    """The file can't be used. The message is shown to the person."""


class Line(BaseModel):
    text: str
    style: Literal["heading", "bullet", "text"]


def _line(text: str, style: str = "text") -> Line | None:
    text = re.sub(r"[ \t\u00a0]+", " ", text).strip()
    if not text:
        return None
    if BULLET.match(text):
        text, style = BULLET.sub("", text).strip(), "bullet"
    return Line(text=text, style=style) if text else None


def read_pdf(data: bytes) -> list[Line]:
    try:
        reader = PdfReader(io.BytesIO(data))
        if reader.is_encrypted and not reader.decrypt(""):
            raise Unreadable("This PDF is locked with a password. Upload an unlocked copy.")
        if len(reader.pages) > MAX_PAGES:
            raise Unreadable(f"This PDF has more than {MAX_PAGES} pages. Upload just your resume.")
        text = "\n".join(page.extract_text() or "" for page in reader.pages)
    except Unreadable:
        raise
    except Exception as error:
        raise Unreadable("We couldn't open this PDF. Try saving it again, or upload the Word file.") from error
    if len(text.strip()) < MIN_TEXT:
        raise Unreadable("This PDF is an image. Upload the Word file or a PDF with selectable text.")
    lines: list[Line] = []
    marker = False
    for raw in text.splitlines():
        # Some PDFs put the bullet mark on a line of its own.
        if re.fullmatch(r"\s*[•‣▪●◦∙\uf0b7\u2043]\s*", raw):
            marker = True
            continue
        line = _line(raw)
        if line:
            if marker:
                line.style = "bullet"
            lines.append(line)
            marker = False
    return lines


def _paragraph(p: Paragraph) -> Line | None:
    name = (p.style.name if p.style is not None else "") or ""
    numbered = p._p.pPr is not None and p._p.pPr.numPr is not None
    style = "text"
    if name.startswith(("Heading", "Title")):
        style = "heading"
    elif numbered or name.startswith("List"):
        style = "bullet"
    return _line(p.text, style)


def _blocks(container) -> list[Line]:
    lines: list[Line] = []
    for block in container.iter_inner_content():
        if isinstance(block, Paragraph):
            lines += [line for part in block.text.split("\n") if (line := _line(part))] if "\n" in block.text \
                else [line for line in [_paragraph(block)] if line]
        elif isinstance(block, Table):
            seen = set()
            for row in block.rows:
                for cell in row.cells:
                    if cell._tc not in seen:  # merged cells repeat
                        seen.add(cell._tc)
                        lines += _blocks(cell)
    return lines


def read_docx(data: bytes) -> list[Line]:
    try:
        with zipfile.ZipFile(io.BytesIO(data)) as archive:
            if sum(item.file_size for item in archive.infolist()) > MAX_UNZIPPED:
                raise Unreadable("This Word file is too large once opened. Remove images and try again.")
        document = Document(io.BytesIO(data))
        lines: list[Line] = []
        header = document.sections[0].header if document.sections else None
        if header is not None and not header.is_linked_to_previous:
            lines += _blocks(header)
        lines += _blocks(document)
    except Unreadable:
        raise
    except Exception as error:
        raise Unreadable("We couldn't open this Word file. Save it as .docx and try again.") from error
    if sum(len(line.text) for line in lines) < MIN_TEXT:
        raise Unreadable("We couldn't find enough text in this file.")
    return lines


def extract(name: str, data: bytes) -> list[Line]:
    kind = name.rsplit(".", 1)[-1].lower()
    if kind == "pdf" and data[:1024].find(b"%PDF-") >= 0:
        lines = read_pdf(data)
    elif kind == "docx" and data[:2] == b"PK":
        lines = read_docx(data)
    else:
        raise Unreadable("Upload a PDF or Word (.docx) file.")
    if sum(len(line.text) for line in lines) > MAX_TEXT:
        raise Unreadable("This resume has too much text. Keep it under 100,000 characters.")
    return lines
