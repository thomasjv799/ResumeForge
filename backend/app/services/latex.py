"""Finds the pieces of a LaTeX resume that can be reworded, and where each one sits. Never runs TeX."""

import re
from dataclasses import dataclass

COMMAND = re.compile(r"\\([A-Za-z]+)\*?|\\(.)", re.DOTALL)
HEADING = re.compile(r"\\(?:cv|resume)?(?:sub)*section\*?\s*(?:\[[^\]]*\])?\s*(?=\{)", re.IGNORECASE)
BULLET = re.compile(r"\\(item|resumeItem|resumeSubItem|cvitem)(?![A-Za-z])\s*(?:\[[^\]]*\])?")
# Commands that end the bullet before them.
STOP = re.compile(r"\\(?:begin|end|item|resume[A-Za-z]*|cvitem|(?:cv)?(?:sub)*section)(?![A-Za-z])", re.IGNORECASE)
# Commands whose first group is their text, so nothing needs separating around them.
WRAPPERS = {"textbf", "textit", "emph", "underline", "textrm", "texttt", "textsf", "textsc", "mbox", "text", "uline"}
SWITCHES = {"small", "footnotesize", "scriptsize", "large", "Large", "LARGE", "huge", "Huge", "normalsize", "bfseries",
            "itshape", "scshape", "centering", "raggedright", "noindent", "par", "hfill", "vfill", "quad", "qquad",
            "item", "newline", "linebreak", "tiny"}
WITH_ARGUMENT = {"begin", "end", "vspace", "hspace", "label", "color", "fontsize", "setlength"}
SYMBOLS = {"textbackslash": "\\", "LaTeX": "LaTeX", "TeX": "TeX", "textbullet": "•", "textendash": "–",
           "textemdash": "—", "ldots": "…", "dots": "…", "textasciitilde": "~", "textasciicircum": "^",
           "textbar": "|", "textless": "<", "textgreater": ">", "textregistered": "®", "slash": "/"}
ESCAPES = {"\\": r"\textbackslash{}", "&": r"\&", "%": r"\%", "$": r"\$", "#": r"\#", "_": r"\_", "{": r"\{",
           "}": r"\}", "~": r"\textasciitilde{}", "^": r"\textasciicircum{}", "<": r"\textless{}",
           ">": r"\textgreater{}"}


@dataclass(frozen=True)
class Span:
    id: str
    section: str
    kind: str  # bullet, text
    text: str
    start: int
    end: int


@dataclass(frozen=True)
class ParsedLatex:
    pieces: list[Span]
    lines: list[str]  # every line of text in reading order, including what can't be edited


def escape(text: str) -> str:
    return "".join(ESCAPES.get(char, char) for char in re.sub(r"\s+", " ", text).strip())


def hide_comments(source: str) -> str:
    """Blanks comments out without moving anything, so positions still match the original."""
    return re.sub(r"\\.|%[^\n]*", lambda m: " " * len(m[0]) if m[0][0] == "%" else m[0], source, flags=re.DOTALL)


def group_end(source: str, start: int) -> int:
    """Position just after the brace that closes the one at `start`."""
    depth, i = 0, start
    while i < len(source):
        if source[i] == "\\":
            i += 2
            continue
        depth += {"{": 1, "}": -1}.get(source[i], 0)
        i += 1
        if depth == 0:
            return i
    raise ValueError("A brace is never closed. Check the { and } in your resume.")


def _tidy(text: str) -> str:
    text = text.replace("---", "—").replace("--", "–").replace("``", "“").replace("''", "”")
    return re.sub(r" +([,;:.!?)])", r"\1", re.sub(r"\s+", " ", text)).strip()


def _plain(source: str, unknown: set[str]) -> str:
    out: list[str] = []
    i = 0
    while i < len(source):
        match = COMMAND.match(source, i)
        if not match:
            char = source[i]
            if char in "$&":
                unknown.add(char)
            out.append({"{": "", "}": "", "~": " ", "&": " ", "$": ""}.get(char, char))
            i += 1
            continue
        name, symbol = match.groups()
        i = match.end()
        if symbol is not None:
            if symbol in "'`\"^~=.":  # accents, such as \'e
                unknown.add(symbol)
            out.append({"\\": " ", ",": " ", " ": " ", "/": "", "-": ""}.get(symbol, symbol))
            continue
        after = re.compile(r"\s*").match(source, i).end()
        grouped = after < len(source) and source[after] == "{"
        if name in WRAPPERS and grouped:
            end = group_end(source, after)
            out.append(_plain(source[after + 1:end - 1], unknown))
            i = end
        elif name == "href" and grouped:
            i = group_end(source, after)
        elif name in WITH_ARGUMENT and grouped:
            i = group_end(source, after)
            if name == "begin":  # skip options such as [leftmargin=1em]
                i = re.compile(r"(?:\s*\[[^\]]*\])?").match(source, i).end()
            out.append(" ")
        elif name in SYMBOLS:
            out.append(SYMBOLS[name])
            i = after + 2 if source[after:after + 2] == "{}" else i
        elif name in SWITCHES or name == "url":
            out.append(" ")
            i = after
        else:
            unknown.add(name)
            out.append(" ")
            i = after
            while i < len(source) and source[i] == "{":
                end = group_end(source, i)
                out.append(_plain(source[i + 1:end - 1], unknown) + " ")
                i = end
    return "".join(out)


def plain(source: str) -> str:
    return _tidy(_plain(hide_comments(source), set()))


def _trim(source: str, start: int, end: int) -> tuple[int, int]:
    while start < end and source[start].isspace():
        start += 1
    while end > start and source[end - 1].isspace():
        end -= 1
    return start, end


def _bullet_span(source: str, start: int, limit: int) -> tuple[int, int]:
    """From just after \\item to wherever that bullet's own text ends."""
    start = _trim(source, start, limit)[0]
    if start < limit and source[start] == "{":
        end = group_end(source, start)
        rest = _trim(source, end, limit)[0]
        if rest >= limit or source[rest] == "}" or STOP.match(source, rest):
            return _trim(source, start + 1, end - 1)
    depth, i = 0, start
    while i < limit:
        if source[i] == "\\":
            if depth == 0 and STOP.match(source, i):
                break
            i += 2
            continue
        if source[i] == "}" and depth == 0:
            break
        depth += {"{": 1, "}": -1}.get(source[i], 0)
        i += 1
    return _trim(source, start, min(i, limit))


def _rows(source: str, start: int, end: int) -> list[tuple[int, int]]:
    """Splits text at line breaks (\\\\) and blank lines."""
    rows, depth, row, i = [], 0, start, start
    while i < end:
        blank = re.compile(r"\n[ \t]*\n").match(source, i, end)
        if depth == 0 and (source.startswith("\\\\", i) or blank):
            rows.append((row, i))
            i = row = blank.end() if blank else i + 2
            continue
        if source[i] == "\\":
            i += 2
            continue
        depth += {"{": 1, "}": -1}.get(source[i], 0)
        i += 1
    rows.append((row, end))
    return [span for a, b in rows if (span := _trim(source, a, b))[0] < span[1]]


def parse(source: str) -> ParsedLatex:
    text = hide_comments(source)
    begin = re.search(r"\\begin\s*\{document\}", text)
    start, limit = (begin.end(), len(text)) if begin else (0, len(text))
    if begin:
        finish = re.compile(r"\\end\s*\{document\}").search(text, start)
        if not finish:
            raise ValueError("\\end{document} is missing. Upload the complete file.")
        limit = finish.start()
    i = start
    while i < limit:  # unbalanced braces make every position unreliable
        if text[i] == "\\":
            i += 2
        elif text[i] == "{":
            i = group_end(text, i)
        elif text[i] == "}":
            raise ValueError("There is an extra closing brace in your resume.")
        else:
            i += 1

    headings = list(HEADING.finditer(text, start, limit))
    pieces: list[Span] = []
    lines: list[str] = []

    def add_line(a: int, b: int) -> None:
        for x, y in _rows(text, a, b):
            if value := plain(source[x:y]):
                lines.append(value)

    def add_piece(a: int, b: int, section: str, kind: str) -> None:
        unknown: set[str] = set()
        value = _tidy(_plain(text[a:b], unknown))
        if not value:
            return
        lines.append(value)
        has_comment = source[a:b] != text[a:b]
        if not unknown and not has_comment and len(value) > 3 and re.search(r"[A-Za-z]{2}", value):
            pieces.append(Span(f"p{len(pieces) + 1}", section, kind, value, a, b))

    add_line(start, headings[0].start() if headings else limit)
    for index, heading in enumerate(headings):
        title_end = group_end(text, heading.end())
        section = plain(source[heading.end():title_end])
        lines.append(section)
        end = headings[index + 1].start() if index + 1 < len(headings) else limit
        position = title_end
        bullets = [m for m in BULLET.finditer(text, title_end, end)]
        for bullet in bullets:
            if bullet.start() < position:
                continue
            add_line(position, bullet.start())
            a, b = _bullet_span(text, bullet.end(), end)
            rows = _rows(text, a, b)
            for x, y in rows:
                add_piece(x, y, section, "bullet" if len(rows) == 1 else "text")
            position = b
        if not bullets:
            for x, y in _rows(text, title_end, end):
                add_piece(x, y, section, "text")
        else:
            add_line(position, end)
    return ParsedLatex(pieces, lines)


def reword(raw: str, new_text: str) -> str:
    """The new wording as LaTeX. Bold, italic and linked phrases that are still there keep their formatting."""
    keep: list[tuple[str, str]] = []
    i = 0
    while i < len(raw):
        match = COMMAND.match(raw, i)
        if not match:
            i += 1
            continue
        name, after = match[1], re.compile(r"\s*").match(raw, match.end()).end()
        i = match.end()
        if name in WRAPPERS | {"href"} and raw[after:after + 1] == "{":
            end = group_end(raw, after)
            if name == "href" and raw[end:end + 1] == "{":
                end = group_end(raw, end)
            if phrase := plain(raw[match.start():end]):
                keep.append((phrase, raw[match.start():end]))
            i = end
    rest, out = re.sub(r"\s+", " ", new_text).strip(), ""
    for phrase, formatted in keep:
        found = re.search(rf"(?<!\w){re.escape(phrase)}(?!\w)", rest)
        if found:
            out += _escape_keeping_space(rest[:found.start()]) + formatted
            rest = rest[found.end():]
    return out + _escape_keeping_space(rest)


def _escape_keeping_space(text: str) -> str:
    return "".join(ESCAPES.get(char, char) for char in text)


def apply(source: str, changes: dict[str, str]) -> str:
    """Puts new wording at its recorded position. With no changes the file comes back exactly as it was."""
    for piece in sorted(parse(source).pieces, key=lambda p: p.start, reverse=True):
        if piece.id in changes:
            source = source[:piece.start] + reword(source[piece.start:piece.end], changes[piece.id]) + source[piece.end:]
    return source
