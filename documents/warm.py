"""Builds sample resumes. The first run downloads the LaTeX files they need; the second is offline, which proves they're all there."""

from pathlib import Path

from app.build import ONLINE, BuildFailed, build_pdf

SAMPLE = Path("warm.tex").read_text()
WORDS = r"""\begin{document}\section*{Name \textbf{bold} \textit{italic} \textbf{\textit{both}} \textsc{Caps}}
{\Huge Name \bfseries Name} {\LARGE a \bfseries a} {\Large a \itshape a} {\large a} {\small a} {\footnotesize a} {\scriptsize a}
\textsf{sans \textbf{bold}} \texttt{mono} \'e -- $\bullet$ $|$ $\sim$\begin{itemize}\item one\end{itemize}\end{document}"""
FONTS = [r"\usepackage{helvet}\renewcommand{\familydefault}{\sfdefault}", r"\usepackage{mathptmx}", r"\usepackage{times}",
         r"\usepackage{palatino}", r"\usepackage{tgheros}", r"\usepackage{tgtermes}", r"\usepackage{tgpagella}",
         r"\usepackage[default]{sourcesanspro}", r"\usepackage[sfdefault]{roboto}", r"\usepackage[sfdefault]{FiraSans}",
         r"\usepackage[default]{lato}", r"\usepackage{libertine}", r"\usepackage{ebgaramond}", r"\usepackage{CormorantGaramond}",
         r"\usepackage[default]{raleway}", r"\usepackage[T1]{fontenc}", r"\usepackage[utf8]{inputenc}\usepackage[T1]{fontenc}\usepackage{lmodern}"]
MODERNCV = r"""\documentclass[11pt,a4paper,sans]{moderncv}\moderncvstyle{%s}\moderncvcolor{blue}\name{Alex}{Rivera}\email{a@example.com}
\begin{document}\makecvtitle\section{Work}\cventry{2020}{Engineer}{Acme}{Pune}{}{Built things}\cvitem{Skills}{Python}\end{document}"""

# Every resume needs these, so the image doesn't build without them.
needed = {f"sample {size}": SAMPLE.replace("letterpaper,11pt", f"{paper},{size}")
          for size, paper in (("10pt", "a4paper"), ("11pt", "letterpaper"), ("12pt", "letterpaper"))}
# Popular extras. One that has gone missing upstream is left out.
extras = {font: rf"\documentclass[{size}]{{article}}{font}{WORDS}" for font in FONTS for size in ("11pt",)}
extras |= {f"moderncv {style}": MODERNCV % style for style in ("classic", "banking", "casual")}
extras |= {name: rf"\documentclass{{{name}}}{WORDS}" for name in ("extarticle", "scrartcl", "report")}

listed = Path("texcache/built.txt")
working = None if ONLINE else set(listed.read_text().splitlines())
built = []
for name, source in {**needed, **extras}.items():
    if working is not None and name not in working:
        continue
    try:
        print(name, len(build_pdf(source)), "bytes", flush=True)
        built.append(name)
    except BuildFailed as error:
        print(name, "FAILED:", error.line, error.message, flush=True)
        if name in needed or not ONLINE:
            raise SystemExit(1) from error
if ONLINE:
    listed.write_text("\n".join(built))
