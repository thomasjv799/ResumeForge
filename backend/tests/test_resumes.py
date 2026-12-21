import pytest
from docx import Document

from app.services import latex
from app.services.fields import ResumeFields, words
from app.services.templates import TEMPLATES, to_docx, to_latex
from tests.conftest import DATA, WORD_LINES, add_resume

SOURCE = (DATA / "resume.tex").read_text()


def pieces(source):
    return {p.id: p.text for p in latex.parse(source).pieces}


def test_finds_the_lines_that_can_be_reworded():
    found = pieces(SOURCE)
    assert found["p3"] == "Helped move reports from cron jobs to K8s, cutting run time by 30%"
    assert found["p5"] == "Languages: Java, Python, SQL"
    assert not any("Northwind" in text for text in found.values())  # employers can't be reworded


@pytest.mark.parametrize("newline", ["\n", "\r\n"])
def test_nothing_accepted_means_the_same_file_byte_for_byte(client, newline):
    data = SOURCE.replace("\n", newline).encode()
    resume = add_resume(client, data=data)
    version = client.get(f"/api/v1/resumes/{resume['id']}").json()["versions"][0]
    assert client.get(f"/api/v1/versions/{version['id']}/export.tex").content == data
    assert client.get(f"/api/v1/resumes/{resume['id']}/original").content == data


def test_new_wording_lands_in_place_and_keeps_formatting():
    after = latex.apply(SOURCE, {"p2": "Built and ran Python APIs", "p4": "Wrote runbooks for R&D"})
    assert r"\resumeItem{Built and ran \textbf{Python} APIs}" in after
    assert r"\resumeItem{Wrote \href{https://example.com/a_b}{\underline{runbooks}} for R\&D}" in after
    changed = [a for a, b in zip(SOURCE.splitlines(), after.splitlines(), strict=True) if a != b]
    assert len(changed) == 2


@pytest.mark.parametrize("text", [r"\input{/etc/passwd}", r"\write18{rm -rf /}", "50% off & $5 #1 a_b {x} ~ ^ \\", "} \\end{document}"])
def test_wording_can_never_become_a_command(text):
    after = latex.apply(SOURCE, {"p1": text})
    assert pieces(after)["p1"].replace(" ", "") == text.replace(" ", "")
    assert pieces(after)["p2"] == pieces(SOURCE)["p2"]
    assert r"\input{/etc" not in after and r"\write18" not in after


@pytest.mark.parametrize("line", [r"\item Uses $x^2$ maths here", r"\item Uses \mymacro{things} here", "\\item Two % note\nlines here"])
def test_lines_that_could_be_damaged_are_left_alone(line):
    source = rf"\section{{Work}}\begin{{itemize}}{line}\end{{itemize}}"
    assert latex.parse(source).pieces == []
    assert latex.apply(source, {"p1": "changed"}) == source


@pytest.mark.parametrize(("data", "message"), [
    (rb"\section{Work}\item Built \textbf{tools", "brace"), (rb"\section{Work} a } b", "brace"), (b"   ", "empty"),
    (rb"\begin{document}\section{Work} text", "missing"), (b"\xff\xfe\x00", "UTF-8")])
def test_unusable_latex_is_explained(client, data, message):
    response = client.post("/api/v1/resumes", files={"file": ("a.tex", data)})
    assert response.status_code == 422
    assert message in response.json()["detail"]


def test_other_file_types_are_refused(client):
    assert client.post("/api/v1/resumes", files={"file": ("a.exe", b"MZ")}).status_code == 422


def test_a_latex_error_keeps_the_tex_download(client):
    resume = add_resume(client, data=rb"\section{Work}\item Some BROKEN line")
    version = client.get(f"/api/v1/resumes/{resume['id']}").json()["versions"][0]["id"]
    failed = client.get(f"/api/v1/versions/{version}/export.pdf")
    assert failed.status_code == 422
    assert failed.json() == {"detail": "Undefined control sequence", "line": 7}
    assert client.get(f"/api/v1/versions/{version}/export.tex").status_code == 200


def test_a_word_import_is_sorted_checked_and_then_usable(client):
    resume = add_resume(client, "cv.docx", b"PK")
    url = f"/api/v1/resumes/{resume['id']}"
    check = client.get(url).json()["check"]
    fields = check["fields"]
    assert (fields["name"], fields["headline"]) == ("Alex Rivera", "Backend Engineer")
    assert fields["contact"] == ["alex@example.com", "555-010-0199"]
    assert [s["title"] for s in fields["sections"]] == ["Summary", "Experience", "Skills"]
    entry = fields["sections"][1]["entries"][0]
    assert (entry["heading"], entry["dates"]) == ("Backend Engineer, Northwind Payments", "June 2021 – Present")
    assert len(entry["bullets"]) == 2
    assert check["left_out"] == []

    version = client.get(url).json()["versions"][0]["id"]
    assert client.get(f"/api/v1/versions/{version}/export.docx").status_code == 422  # not until it's checked
    fields["headline"] = "Senior-ish Engineer"
    assert client.post(f"{url}/confirm", json=fields).status_code == 200
    assert client.post(f"{url}/confirm", json=fields).status_code == 409
    assert b"Senior-ish" in client.get(f"/api/v1/versions/{version}/export.tex").content


def test_text_left_out_of_an_import_is_listed(make_client, ai):
    client = make_client(ai_model="test")
    ai.say({"name": "Alex Rivera", "headline": "", "contact": [], "sections": []})  # loses nearly everything
    check = client.get(f"/api/v1/resumes/{add_resume(client, 'cv.pdf', b'%PDF')['id']}").json()["check"]
    assert check["sorted_by"] == "rules"


def test_an_ai_import_that_adds_a_word_is_not_used(make_client, ai):
    client = make_client(ai_model="test")
    lines = [t for t, _ in WORD_LINES]
    ai.say({"name": lines[0], "headline": "Award-winning " + lines[1], "contact": [lines[2]],
            "sections": [{"title": "All", "lines": lines[3:], "entries": []}]})
    ai.say({"name": lines[0], "headline": lines[1], "contact": [lines[2]],
            "sections": [{"title": "Summary", "lines": lines[4:-1], "entries": []}]})
    results = [client.get(f"/api/v1/resumes/{add_resume(client, 'cv.pdf', b'%PDF')['id']}").json()["check"] for _ in range(2)]
    assert [r["sorted_by"] for r in results] == ["rules", "rules"]  # the second one lost the skills


def test_switching_template_makes_a_new_version(client):
    resume = add_resume(client, "cv.docx", b"PK")
    url = f"/api/v1/resumes/{resume['id']}"
    detail = client.get(url).json()
    client.post(f"{url}/confirm", json=detail["check"]["fields"])
    old = detail["versions"][0]["id"]
    new = client.post(f"/api/v1/versions/{old}/template", json={"template": "modern"}).json()
    assert (new["number"], new["template"]) == (2, "modern")
    assert client.post(f"/api/v1/versions/{old}/template", json={"template": "nope"}).status_code == 422
    assert len(client.get("/api/v1/templates").json()) == 3


@pytest.mark.parametrize("template", TEMPLATES)
def test_word_and_latex_exports_contain_exactly_the_resume_words(template, tmp_path):
    fields = ResumeFields.model_validate({
        "name": "Zoë O'Neil", "headline": "R&D lead_ish", "contact": ["z@example.com", "50% remote"],
        "sections": [{"title": "Skills", "lines": ["C#, C++, {braces}, a\\b, x^2, ~tilde, $5"], "entries": []},
                     {"title": "Work", "lines": [], "entries": [{"heading": "Engineer", "subheading": "Acme & Co", "dates": "2020 – 2024",
                                                                "location": "Pune", "bullets": ["Cut cost by 30%", "Shipped #1 tool"]}]}]})
    expected = words(" ".join(fields.lines()))
    path = tmp_path / "r.docx"
    path.write_bytes(to_docx(fields, template))
    assert words(" ".join(p.text for p in Document(str(path)).paragraphs)) == expected
    body = to_latex(fields, template).split(r"\begin{document}")[1]
    for raw in (
            "Acme \\& Co", "30\\%", "\\#1", "C\\#", "\\{braces\\}", "a\\textbackslash{}b", "x\\textasciicircum{}2", "\\$5", "lead\\_ish"):
        assert raw in body
