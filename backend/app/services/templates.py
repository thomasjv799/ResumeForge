"""Fills a resume's fields into one of three layouts, as LaTeX or Word. All are single-column."""

import io
from dataclasses import dataclass

from docx import Document
from docx.enum.text import WD_ALIGN_PARAGRAPH, WD_TAB_ALIGNMENT
from docx.oxml import OxmlElement
from docx.oxml.ns import qn
from docx.shared import Inches, Pt, RGBColor

from app.services.fields import ResumeFields
from app.services.latex import escape


@dataclass(frozen=True)
class Template:
    id: str
    name: str
    description: str
    margin: float
    size: int
    color: str
    centered: bool
    sans: bool
    rule: bool


TEMPLATES = {t.id: t for t in [
    Template("classic", "Classic", "Serif type, centred name and ruled headings", 0.8, 11, "1F1F28", True, False, True),
    Template("modern", "Modern", "Clean sans-serif type with a violet accent", 0.8, 10, "5238C4", False, True, True),
    Template("compact", "Compact", "Tight spacing that fits more on one page", 0.6, 10, "1F1F28", False, False, False),
]}


def to_latex(fields: ResumeFields, template_id: str) -> str:
    t = TEMPLATES[template_id]
    gap = "2pt" if t.id == "compact" else "5pt"
    align = r"\centering" if t.centered else r"\raggedright"
    out = [
        rf"\documentclass[{t.size}pt,letterpaper]{{article}}",
        rf"\usepackage[margin={t.margin}in]{{geometry}}",
        r"\usepackage{lmodern}", r"\usepackage{xcolor}", r"\usepackage{titlesec}", r"\usepackage{enumitem}",
        r"\usepackage[hidelinks]{hyperref}",
        rf"\definecolor{{accent}}{{HTML}}{{{t.color}}}",
        *([r"\renewcommand{\familydefault}{\sfdefault}"] if t.sans else []),
        r"\pagestyle{empty}", r"\setlength{\parindent}{0pt}", r"\raggedright",
        r"\hyphenpenalty=10000", r"\exhyphenpenalty=10000",
        r"\titleformat{\section}{\color{accent}\large\bfseries}{}{0pt}{}" + (r"[\titlerule]" if t.rule else ""),
        rf"\titlespacing*{{\section}}{{0pt}}{{{'6pt' if t.id == 'compact' else '11pt'}}}{{4pt}}",
        r"\setlist[itemize]{leftmargin=1.2em,itemsep=1pt,topsep=2pt,parsep=0pt}",
        r"\begin{document}",
        rf"{{{align} {{\LARGE\bfseries\color{{accent}} {escape(fields.name)}}}\par",
    ]
    if fields.headline:
        out.append(rf"\vspace{{2pt}} {escape(fields.headline)}\par")
    if fields.contact:
        out.append(r"\vspace{2pt}{\small " + r" \textbar{} ".join(map(escape, fields.contact)) + r"}\par")
    out.append("}")
    for section in fields.sections:
        out.append(rf"\section*{{{escape(section.title)}}}")
        out += [escape(line) + r"\par" for line in section.lines]
        for entry in section.entries:
            if entry.heading or entry.dates:
                out.append(rf"\textbf{{{escape(entry.heading)}}}\hfill {escape(entry.dates)}\par")
            if entry.subheading or entry.location:
                out.append(rf"\textit{{{escape(entry.subheading)}}}\hfill {escape(entry.location)}\par")
            if entry.bullets:
                out += [r"\begin{itemize}", *(rf"\item {{{escape(b)}}}" for b in entry.bullets), r"\end{itemize}"]
            out.append(rf"\vspace{{{gap}}}")
    return "\n".join([*out, r"\end{document}", ""])


def to_docx(fields: ResumeFields, template_id: str) -> bytes:
    t = TEMPLATES[template_id]
    document = Document()
    page = document.sections[0]
    page.page_width, page.page_height = Inches(8.5), Inches(11)
    page.left_margin = page.right_margin = page.top_margin = page.bottom_margin = Inches(t.margin)
    color, font = RGBColor.from_string(t.color), "Calibri" if t.sans else "Cambria"
    normal = document.styles["Normal"]
    normal.font.name, normal.font.size = font, Pt(t.size)
    normal.element.rPr.rFonts.set(qn("w:eastAsia"), font)
    normal.paragraph_format.space_after = Pt(0)
    normal.paragraph_format.space_before = Pt(0)
    heading = document.styles["Heading 1"]
    heading.font.name, heading.font.size, heading.font.color.rgb = font, Pt(t.size + 2), color
    heading.element.rPr.rFonts.set(qn("w:asciiTheme"), "")
    for theme in ("asciiTheme", "hAnsiTheme", "eastAsiaTheme", "cstheme"):
        heading.element.rPr.rFonts.attrib.pop(qn(f"w:{theme}"), None)
    heading.paragraph_format.space_before = Pt(6 if t.id == "compact" else 11)
    heading.paragraph_format.space_after = Pt(3)

    def paragraph(text: str, *, bold=False, italic=False, size=None, colored=False, center=False, before=0):
        p = document.add_paragraph()
        run = p.add_run(text)
        run.bold, run.italic = bold, italic
        if size:
            run.font.size = Pt(size)
        if colored:
            run.font.color.rgb = color
        if center:
            p.alignment = WD_ALIGN_PARAGRAPH.CENTER
        p.paragraph_format.space_before = Pt(before)
        return p

    def two_sides(left: str, right: str, *, bold=False, italic=False, before=0):
        p = paragraph(left, bold=bold, italic=italic, before=before)
        p.paragraph_format.keep_with_next = True
        if right:
            p.paragraph_format.tab_stops.add_tab_stop(Inches(8.5 - 2 * t.margin), WD_TAB_ALIGNMENT.RIGHT)
            p.add_run("\t" + right)

    paragraph(fields.name, bold=True, size=t.size + 8, colored=True, center=t.centered)
    if fields.headline:
        paragraph(fields.headline, center=t.centered, before=2)
    if fields.contact:
        paragraph(" | ".join(fields.contact), size=t.size - 1, center=t.centered, before=2)
    for section in fields.sections:
        h = document.add_heading(section.title, level=1)
        if t.rule:
            border, bottom = OxmlElement("w:pBdr"), OxmlElement("w:bottom")
            for key, value in {"val": "single", "sz": "6", "space": "1", "color": t.color}.items():
                bottom.set(qn(f"w:{key}"), value)
            border.append(bottom)
            h._p.get_or_add_pPr().append(border)
        for line in section.lines:
            paragraph(line)
        for entry in section.entries:
            before = 2 if t.id == "compact" else 5
            if entry.heading or entry.dates:
                two_sides(entry.heading, entry.dates, bold=True, before=before)
            if entry.subheading or entry.location:
                two_sides(entry.subheading, entry.location, italic=True)
            for bullet in entry.bullets:
                document.add_paragraph(bullet, style="List Bullet")
    document.core_properties.author = fields.name
    document.core_properties.title = "Resume"
    document.core_properties.comments = ""
    buffer = io.BytesIO()
    document.save(buffer)
    return buffer.getvalue()
