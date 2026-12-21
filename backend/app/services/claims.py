"""The code half of the no-invention check: finds anything in new wording that the person never said."""

import re

from app.services import skills

NUMBER = re.compile(r"\d[\d,]*(?:\.\d+)?")
NUMBER_WORDS = set("two three four five six seven eight nine ten eleven twelve twenty thirty forty fifty hundred hundreds "
                   "thousand thousands million millions billion dozen dozens double doubled doubling triple tripled "
                   "tripling quadrupled half halved halving twice multiple numerous".split())
# Words that make a bigger claim about someone's part in the work.
STRONGER = set("lead leads led leading leadership manage managed manages managing manager head headed heading own owned "
               "owning ownership direct directed directing spearhead spearheaded spearheading architect architected "
               "architecting found founded founding cofounded pioneer pioneered pioneering oversee oversaw overseeing "
               "supervise supervised supervising mentor mentored mentoring coach coached coaching launch launched "
               "launching invent invented inventing expert expertise senior principal award awarded winning certified "
               "certification champion championed drove driving established establishing orchestrated proficient "
               "fluent mastery extensive extensively solely independently singlehandedly best top leading-edge".split())
HEDGES = set("help helped helping helps assist assisted assisting support supported supporting contribute contributed "
             "contributing participate participated participating exposure familiar familiarity basic learning shadowed "
             "coursework introductory some occasionally part-time intern internship".split())
# Everyday resume words that say nothing new by themselves.
PLAIN = set("about across after alongside already also analyze analyzed apply applied applying areas based before being "
            "better between build building built business clear clearly code collaborate collaborated collaborating "
            "collaboration company complete completed create created creating custom customer customers daily deliver "
            "delivered delivering delivery design designed designing develop developed developing development during each "
            "effective effectively efficient efficiently engineer engineering enable enabled enabling ensure ensured "
            "ensuring environment existing experience experienced feature features focus focused focusing high improve "
            "improved improvement improvements improving include included including industry internal implement "
            "implemented implementing implementation integrate integrated integrating integration join maintain "
            "maintained maintaining maintenance make making needs operate operated operating operations other partner "
            "partnered partnering people perform performed performing platform platforms practice practices problem "
            "problems process processes processing produce produced producing product products program programs project "
            "projects provide provided providing quality quickly reduce reduced reducing related reliable reliably "
            "requirements responsible results role service services skill skills software solution solutions solve "
            "solving strong system systems task tasks team teams technical technology technologies their these those "
            "through throughout tool tools tooling using user users various while where which with within work worked "
            "working write writing written wrote years your".split())
WORD = re.compile(r"[A-Za-z][A-Za-z'’-]*")


def _stem(word: str) -> str:
    word = word.lower().replace("’", "'").removesuffix("'s")
    for ending in ("ings", "ing", "ies", "ied", "ed", "es", "s", "d", "e", "y"):
        if word.endswith(ending) and len(word) - len(ending) >= 4:
            return word[: -len(ending)]
    return word


def _stems(text: str) -> set[str]:
    return {_stem(word) for word in WORD.findall(text)}


def _numbers(text: str) -> set[str]:
    return {n.replace(",", "").rstrip(".") for n in NUMBER.findall(text)}


def new_claims(old: str, new: str, *, resume: str, facts: str = "", job: str = "") -> list[str]:
    """What the new wording adds, in words the person can check. Empty means code found nothing new.

    Numbers must come from the line being changed, so a figure can't move from one job to another."""
    known = f"{resume}\n{facts}"
    known_stems, old_stems = _stems(known), _stems(f"{old}\n{facts}")
    claims: list[str] = []

    for number in NUMBER.finditer(new):
        value = number[0].replace(",", "").rstrip(".")
        if value not in _numbers(f"{old}\n{facts}"):
            claims.append(f"the number {number[0].rstrip(',.')}")

    known_skills = skills.find(known)
    found = skills.find(new)
    claims += [f"“{written}”" for name, written in found.items() if name not in known_skills]
    covered = {_stem(w) for written in found.values() for w in WORD.findall(written)}

    old_words = {w.lower() for w in WORD.findall(f"{old}\n{facts}")}
    new_words = [w.lower() for w in WORD.findall(new)]
    for word in new_words:
        if word in NUMBER_WORDS and word not in old_words:
            claims.append(f"“{word}”")
        elif word in STRONGER and _stem(word) not in old_stems:
            claims.append(f"a stronger claim, “{word}”")
    kept = {_stem(w) for w in new_words}
    claims += [f"it no longer says “{w.lower()}”" for w in WORD.findall(old)
               if w.lower() in HEDGES and not any(_stem(h) in kept for h in _same_hedge(w.lower()))]

    # Names: a capital letter anywhere but the start of a sentence, or letters mixed with digits and symbols.
    for match in re.finditer(r"[^\s,;()“”\"]+", new):
        token = match[0].strip(".:!?'’")
        starts_sentence = match.start() == 0 or re.search(r"[.!?:•–—]\s*$", new[:match.start()])
        name_like = re.search(r"[A-Za-z]", token) and (
            re.search(r"[a-z][A-Z]|[A-Z]{2}|\d|[+#]", token) or token[0].isupper() and not starts_sentence)
        if name_like and not re.search(rf"(?<!\w){re.escape(token.lower())}(?!\w)", known.lower()):
            parts = {_stem(w) for w in WORD.findall(token)}
            if not parts <= known_stems | covered and not re.fullmatch(r"\d[\d,.]*[%kKmMbBxX+]*", token):
                claims.append(f"“{token}”")

    # Terms lifted from the job posting that the resume never mentions.
    job_stems = _stems(job) - known_stems - {_stem(w) for w in PLAIN} - covered
    claims += [f"“{word}”, from the job posting" for word in WORD.findall(new)
               if len(word) >= 5 and _stem(word) in job_stems and word.lower() not in STRONGER | NUMBER_WORDS]

    unique: list[str] = []
    seen_words = " ".join(claims).lower()
    for claim in claims:
        if claim not in unique and not (claim.endswith("job posting") and seen_words.count(claim.split("”")[0].lower() + "”") > 1
                                        and any(c.startswith(claim.split(",")[0]) for c in unique)):
            unique.append(claim)
    return unique


def _same_hedge(word: str) -> set[str]:
    for family in ({"help", "helped", "helping", "helps", "assist", "assisted", "assisting", "support", "supported",
                    "supporting", "contribute", "contributed", "contributing", "participate", "participated",
                    "participating"}, {"familiar", "familiarity", "exposure", "basic", "introductory"}):
        if word in family:
            return family
    return {word}
