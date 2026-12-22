"""Builds sample resumes. The first run downloads the LaTeX files they need; the second is offline, which proves they're all there."""

from pathlib import Path

from app.build import ONLINE, BuildFailed, build_pdf

SAMPLE = Path("warm.tex").read_text()
WORDS = r"""\begin{document}\section*{Name \textbf{bold} \textit{italic} \textbf{\textit{both}} \textsc{Caps}}
{\Huge Name \bfseries Name} {\LARGE a \bfseries a} {\Large a \itshape a} {\large a} {\small a} {\footnotesize a} {\scriptsize a}
\textsf{sans \textbf{bold}} \texttt{mono} \'e -- $\bullet$ $|$ $\sim$\begin{itemize}\item one\end{itemize}\end{document}"""
# Every weight, slant and size a resume is likely to use, so a font isn't missing the first time
# someone writes in italics. Symbols such as a bullet or a times sign are math, which has fonts of its own.
SHAPES = r"""\makeatletter\@for\family:=\rmdefault,\sfdefault,\ttdefault\do{\@for\series:=m,b,bx\do{\@for\shape:=n,it,sl,sc\do{%
\@for\size:=5,6,7,8,9,10,10.95,12,14.4,17.28,20.74,24.88\do{%
{\fontfamily{\family}\fontseries{\series}\fontshape{\shape}\fontsize{\size}{\size}\selectfont Aa1 }}}}}
\@for\size:=5,6,7,8,9,10,10.95,12,14.4,17.28,20.74,24.88\do{%
{\fontsize{\size}{\size}\selectfont $x^{2^2}\pm\sum y\bullet\mathbf{b}\mathit{i}\mathsf{s}\mathtt{t}$ \boldmath$x^{2^2}\pm\sum y$ }}\makeatother"""
WORDS = WORDS.replace(r"\end{document}", SHAPES + r"\end{document}")
FONTS = ["", r"\usepackage[OT1]{fontenc}", r"\usepackage{helvet}\renewcommand{\familydefault}{\sfdefault}", r"\usepackage{mathptmx}", r"\usepackage{times}",
         r"\usepackage{palatino}", r"\usepackage{tgheros}", r"\usepackage{tgtermes}", r"\usepackage{tgpagella}",
         r"\usepackage[default]{sourcesanspro}", r"\usepackage[sfdefault]{roboto}", r"\usepackage[sfdefault]{FiraSans}",
         r"\usepackage[default]{lato}", r"\usepackage{libertine}", r"\usepackage{ebgaramond}", r"\usepackage{CormorantGaramond}",
         r"\usepackage[default]{raleway}", r"\usepackage[T1]{fontenc}", r"\usepackage[utf8]{inputenc}\usepackage[T1]{fontenc}\usepackage{lmodern}"]
MODERNCV = r"""\documentclass[11pt,a4paper,sans]{moderncv}\moderncvstyle{%s}\moderncvcolor{blue}\name{Alex}{Rivera}\email{a@example.com}
\begin{document}\makecvtitle\section{Work}\cventry{2020}{Engineer}{Acme}{Pune}{}{Built things}\cvitem{Skills}{Python}\end{document}"""

# Every resume needs these, so the image doesn't build without them.
needed = {f"sample {size}": SAMPLE.replace("letterpaper,11pt", f"{paper},{size}")
          for size, paper in (("10pt", "a4paper"), ("11pt", "letterpaper"), ("12pt", "letterpaper"))}
needed["default fonts"] = rf"\documentclass{{article}}{WORDS}"
# Popular extras. One that has gone missing upstream is left out.
extras = {font or "plain": rf"\documentclass[11pt]{{article}}{font}{WORDS}" for font in FONTS}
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
