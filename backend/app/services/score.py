"""The match score: the share of a job's requirements the resume shows evidence for. Required items count double."""

import re
from uuid import uuid4

from pydantic import BaseModel, Field

from app.services import skills

PREFERRED = re.compile(r"prefer|nice[- ]to[- ]have|bonus|\bplus\b|desirable|ideally|good to have", re.I)
REQUIRED = re.compile(r"require|must[- ]have|you have|you.ll need|qualifications|what we.re looking for", re.I)


class Requirement(BaseModel):
    id: str = Field(default_factory=lambda: uuid4().hex[:8], max_length=32)
    text: str = Field(min_length=1, max_length=300)
    keywords: list[str] = Field(default=[], max_length=8)
    required: bool = True


class Evidence(BaseModel):
    requirement: Requirement
    status: str  # met, partly, missing, unscored
    quote: str | None = None


class Score(BaseModel):
    value: int | None
    evidence: list[Evidence]


def from_rules(description: str) -> list[Requirement]:
    """Finds named skills in a posting without AI. Lines under a 'nice to have' heading count as preferred."""
    found: dict[str, Requirement] = {}
    preferred_block = False
    for line in description.splitlines():
        if len(line.strip()) < 60 and (PREFERRED.search(line) or REQUIRED.search(line)):
            preferred_block = bool(PREFERRED.search(line))
        for sentence in re.split(r"(?<=[.;])\s+", line):
            optional = preferred_block or bool(PREFERRED.search(sentence))
            for name in skills.find(sentence):
                if name not in found:
                    found[name] = Requirement(text=name, keywords=[name], required=not optional)
                elif not optional:
                    found[name].required = True
    return list(found.values())[:25]


def score(requirements: list[Requirement], lines: list[str]) -> Score:
    evidence, points, total = [], 0.0, 0
    for item in requirements:
        if not item.keywords:
            evidence.append(Evidence(requirement=item, status="unscored"))
            continue
        shown = {k: next((line for line in lines if skills.mentions(line, k)), None) for k in item.keywords}
        hits = [line for line in shown.values() if line]
        status = "met" if len(hits) == len(shown) else "partly" if hits else "missing"
        # Quote the line that proves the most.
        quote = max(hits, key=lambda line: sum(skills.mentions(line, k) for k in shown), default=None)
        weight = 2 if item.required else 1
        total += weight
        points += weight * {"met": 1, "partly": 0.5, "missing": 0}[status]
        evidence.append(Evidence(requirement=item, status=status, quote=quote))
    return Score(value=round(100 * points / total) if total else None, evidence=evidence)
