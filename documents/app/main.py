from fastapi import FastAPI, HTTPException, Response, UploadFile
from pydantic import BaseModel, Field

from app import sandbox
from app.build import BuildFailed, build_pdf
from app.extract import Line, Unreadable, extract

MAX_UPLOAD = 5 * 1024 * 1024

app = FastAPI(title="Resume Forge documents")


class Extracted(BaseModel):
    lines: list[Line]


class BuildRequest(BaseModel):
    source: str = Field(min_length=1, max_length=400_000)


@app.get("/health")
def health() -> dict[str, str]:
    if not sandbox.available():
        raise HTTPException(503, {"message": "This system can't confine LaTeX. It needs Linux 5.13 or later with Landlock."})
    return {"status": "ok"}


@app.post("/extract")
def extract_file(file: UploadFile) -> Extracted:
    data = file.file.read(MAX_UPLOAD + 1)
    if len(data) > MAX_UPLOAD:
        raise HTTPException(422, {"message": "This file is larger than 5 MB."})
    try:
        return Extracted(lines=extract(file.filename or "", data))
    except Unreadable as error:
        raise HTTPException(422, {"message": str(error)}) from error


@app.post("/pdf")
def pdf(request: BuildRequest) -> Response:
    try:
        return Response(build_pdf(request.source), media_type="application/pdf")
    except BuildFailed as error:
        raise HTTPException(422, {"message": error.message, "line": error.line}) from error
