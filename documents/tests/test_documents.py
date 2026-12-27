"""Runs inside the container, because that's where LaTeX is. The command is in the Dockerfile."""

import io
import re
import subprocess
import tempfile
from pathlib import Path

import pytest
from docx import Document
from fastapi.testclient import TestClient
from pypdf import PdfReader, PdfWriter

from app.main import app

client = TestClient(app)
PAGE = r"\documentclass{article}\begin{document}%s\end{document}"


def pdf(body, **kwargs):
    return client.post("/pdf", json={"source": PAGE % body}, **kwargs)


def text(data):
    return " ".join(page.extract_text() for page in PdfReader(io.BytesIO(data)).pages)


def extract(name, data):
    return client.post("/extract", files={"file": (name, data)})


def test_health():
    assert client.get("/health").status_code == 200


def test_builds_a_pdf_with_no_network():
    response = pdf("Alex Rivera")
    assert response.status_code == 200, response.text
    assert "Alex Rivera" in text(response.content)


def test_the_common_pdftex_lines_do_not_break_the_build():
    source = "\\documentclass{article}\n\\input{glyphtounicode}\n\\pdfgentounicode=1\n\\begin{document}Hi\\end{document}"
    assert client.post("/pdf", json={"source": source}).status_code == 200


@pytest.mark.parametrize("size", ["10pt", "11pt", "12pt"])
def test_the_default_fonts_are_all_here(size):
    words = r"\textit{a \textbf{b}} \textsc{c \textbf{d}} \textsl{e} \texttt{f \textit{g}} \textsf{h \textbf{i}} \emph{j} $x^2 \pm y$ "
    body = "".join(rf"{{\{s} {words}}}" for s in ("tiny", "scriptsize", "footnotesize", "small", "large", "Large", "LARGE", "huge", "Huge"))
    response = client.post("/pdf", json={"source": rf"\documentclass[{size}]{{article}}\begin{{document}}{body}\end{{document}}"})
    assert response.status_code == 200, response.text


def test_errors_name_the_line():
    source = "\\documentclass{article}\n\\begin{document}\nFine\n\\nosuchcommand\n\\end{document}"
    response = client.post("/pdf", json={"source": source})
    assert response.status_code == 422
    assert response.json()["detail"]["line"] == 4


@pytest.fixture(scope="module")
def someone_elses_build():
    """Another person's resume, being built at the same moment by the same user."""
    with tempfile.TemporaryDirectory(prefix="build-") as folder:
        Path(folder, "resume.tex").write_text("private words")
        process = subprocess.Popen(["sleep", "300"], cwd=folder)
        yield [f"{folder}/resume.tex", f"/proc/{process.pid}/cwd/resume.tex"]
        process.kill()
        process.wait()


@pytest.mark.parametrize("command", [r"\input{PATH}", r"\newread\f\openin\f=PATH \read\f to\x \x", r"\input{|cat PATH}"])
def test_a_resume_cannot_read_other_files(command, someone_elses_build):
    harmless = "".join(rf"\catcode`\{c}=12 " for c in "_#$&^")  # so the file's own characters don't stop the build
    for path in ["/etc/passwd", "/srv/app/main.py", "/proc/self/environ", "../../etc/passwd", *someone_elses_build]:
        response = pdf(harmless + "Start " + command.replace("PATH", path))
        found = text(response.content) if response.status_code == 200 else response.text
        assert not re.search(r"root:|import|PATH=|HOSTNAME|private", found), path


def test_a_resume_can_still_read_its_own_folder():
    # Proves the test above can see a file when reading is allowed.
    response = pdf(r"\newwrite\o\immediate\openout\o=mine.txt \immediate\write\o{own words}\immediate\closeout\o "
                   r"\newread\f\openin\f=mine.txt \read\f to\x \x")
    assert "own words" in text(response.content)


def test_a_resume_cannot_run_commands():
    response = pdf(r"\immediate\write18{touch /tmp/owned}\input{|id}Done")
    found = text(response.content) if response.status_code == 200 else response.text
    assert "uid=" not in found
    with pytest.raises(FileNotFoundError):
        open("/tmp/owned")


def test_an_endless_resume_is_stopped(monkeypatch):
    monkeypatch.setattr("app.build.TIMEOUT", 4)
    assert pdf(r"\def\x{\x}\x").status_code == 422


def test_a_missing_package_is_explained():
    source = r"\documentclass{article}\usepackage{nosuchpackage}\begin{document}Hi\end{document}"
    response = client.post("/pdf", json={"source": source})
    assert response.status_code == 422
    assert "nosuchpackage" in response.json()["detail"]["message"]


def word(build):
    document, out = Document(), io.BytesIO()
    build(document)
    document.save(out)
    return out.getvalue()


def test_reads_word_paragraphs_and_tables_in_order():
    def build(document):
        document.add_heading("Experience", 1)
        document.add_paragraph("Built things", style="List Bullet")
        row = document.add_table(1, 2).rows[0]
        row.cells[0].text, row.cells[1].text = "Acme", "2020 – 2024"
        document.add_paragraph("Skills")

    lines = extract("cv.docx", word(build)).json()["lines"]
    assert [line["text"] for line in lines][:2] == ["Experience", "Built things"]
    assert [line["style"] for line in lines][:2] == ["heading", "bullet"]
    joined = " ".join(line["text"] for line in lines)
    assert joined.index("Acme") < joined.index("2020") < joined.index("Skills")


def test_reads_a_pdf():
    built = pdf("Alex Rivera\\par Backend Engineer with lots of experience in Python").content
    assert "Alex Rivera" in " ".join(line["text"] for line in extract("cv.pdf", built).json()["lines"])


def test_scans_and_broken_files_are_explained():
    out, writer = io.BytesIO(), PdfWriter()
    writer.add_blank_page(200, 200)
    writer.write(out)
    for name, data in (("a.pdf", out.getvalue()), ("a.pdf", b"%PDF-nope"), ("a.docx", b"PK nope"), ("a.exe", b"MZ")):
        response = extract(name, data)
        assert response.status_code == 422, name
        assert response.json()["detail"]
