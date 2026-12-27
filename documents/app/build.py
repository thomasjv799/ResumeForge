"""Turns LaTeX into a PDF. The source is untrusted: no shell, no network, hard limits, and no files but its own."""

import os
import re
import shutil
import subprocess
import sys
import tempfile
from pathlib import Path

TIMEOUT = int(os.environ.get("BUILD_TIMEOUT", "40"))
MAX_PDF = 10 * 1024 * 1024
TECTONIC = shutil.which("tectonic") or "/usr/local/bin/tectonic"
CACHE = os.environ.get("TECTONIC_CACHE_DIR", "/srv/texcache")
SANDBOX = str(Path(__file__).with_name("sandbox.py"))
# Set only while building the image, to download the LaTeX packages once. Our own file, so no limits then.
ONLINE = os.environ.get("TECTONIC_ONLINE") == "1"

# These lines only help pdfTeX copy text correctly. Tectonic does it by itself and fails on them.
PDFTEX_ONLY = re.compile(r"\\input\s*\{?glyphtounicode(?:\.tex)?\}?|\\pdfgentounicode\s*=\s*1")
ERROR = re.compile(r"^error:\s*(.*)$", re.MULTILINE)


class BuildFailed(Exception):
    def __init__(self, message: str, line: int | None = None):
        super().__init__(message)
        self.message, self.line = message, line


def _explain(output: str) -> BuildFailed:
    if missing := re.search(r"File [`']([\w./-]+)' not found", output):
        return BuildFailed(f"This resume uses {missing[1]}, which isn't available here.")
    if missing := re.search(r'Font .*?="?\[?([\w .-]+).*? not loadable', output):
        return BuildFailed(f"This resume uses the font {missing[1]}, which isn't available here.")
    for message in ERROR.findall(output):
        found = re.match(r"resume\.tex:(\d+):\s*(.*)", message)
        if found:
            return BuildFailed(found[2].strip(" !")[:300], int(found[1]))
    return BuildFailed("LaTeX couldn't build this resume. Check the source and try again.")


def build_pdf(source: str) -> bytes:
    # Blank the lines out instead of deleting them, so error line numbers still match.
    source = PDFTEX_ONLY.sub("", source)
    with tempfile.TemporaryDirectory(prefix="build-") as folder:
        (Path(folder) / "resume.tex").write_text(source, encoding="utf-8")
        command = [TECTONIC, "-X", "compile", "--untrusted", "--outdir", folder, "resume.tex"]
        if not ONLINE:
            command.insert(3, "--only-cached")
            command = [sys.executable, "-I", SANDBOX, folder, CACHE, str(TIMEOUT), str(MAX_PDF * 2), *command]
        try:
            run = subprocess.run(command, cwd=folder, capture_output=True, timeout=TIMEOUT, env={
                "PATH": "/usr/bin:/bin", "HOME": folder, "TMPDIR": folder, "TECTONIC_CACHE_DIR": CACHE})
        except subprocess.TimeoutExpired as error:
            raise BuildFailed("This resume took too long to build.") from error
        output = (run.stdout + run.stderr).decode("utf-8", "replace")
        pdf = Path(folder) / "resume.pdf"
        if run.returncode != 0 or not pdf.is_file():
            if ONLINE:
                print(run.returncode, output[-3000:])
            raise _explain(output)
        if pdf.stat().st_size > MAX_PDF:
            raise BuildFailed("The PDF is too large.")
        return pdf.read_bytes()
