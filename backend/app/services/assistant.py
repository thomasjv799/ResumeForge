"""The chat beside an open tailoring. Its only power is to propose an edit, which is checked like any other."""

import json
from uuid import UUID

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core.errors import Invalid, Unavailable
from app.db.models import ChatMessage
from app.services import limits, resumes, tailoring
from app.services.ai import AI

PROPOSE = {"type": "function", "function": {
    "name": "propose_edit",
    "description": "Suggest new wording for one resume line. The person sees it in their list and decides.",
    "parameters": {"type": "object", "additionalProperties": False, "required": ["piece_id", "new_text", "reason"],
                   "properties": {"piece_id": {"type": "string", "description": "The line's id, without brackets"},
                                  "new_text": {"type": "string"}, "reason": {"type": "string"}}}}}
PROMPT = f"""You help one person tailor their resume to one job. Answer briefly and plainly. Explain edits, point out gaps,
and ask about experience they may have left out. To suggest wording, call propose_edit. You can't accept edits, delete
anything or export, so tell the person which button to press. If they say they have experience the resume doesn't show, you
may propose it, and they will be asked to confirm it.
{tailoring.RULES}
{tailoring.UNTRUSTED}"""


def messages(db: Session, owner: UUID, tailoring_id: UUID) -> list[ChatMessage]:
    return list(db.scalars(select(ChatMessage).where(
        ChatMessage.owner_id == owner, ChatMessage.tailoring_id == tailoring_id).order_by(ChatMessage.created_at)))


def _context(state: tailoring.State) -> str:
    _, after = state.scores()
    lines = "\n".join(f"[{p.id}] ({p.section}) {p.text}" for p in resumes.pieces(state.version))
    edits = "\n".join(f"- [{e.piece_id}] “{e.old_text}” to “{e.new_text}”. Reason: {e.reason} "
                      f"Check: {e.check_status}{' (' + '; '.join(e.claims) + ')' if e.claims else ''}. {e.decision}."
                      for e in state.edits)
    wanted = "\n".join(f"- {e.requirement.text}: {e.status}" for e in after.evidence)
    return (f"<data>\nJob: {state.job.title} at {state.job.company}\n{state.job.description[:12_000]}\n\n"
            f"Requirements:\n{wanted}\n\nResume lines:\n{lines}\n\nEdits:\n{edits or 'None'}\n</data>")


def ask(db: Session, ai: AI, owner: UUID, tailoring_id: UUID, question: str) -> ChatMessage:
    if not ai.enabled:
        raise Unavailable("The assistant needs AI, which isn't connected yet.")
    question = question.strip()
    if not question:
        raise Invalid("Write a message first.")
    state = tailoring.load(db, owner, tailoring_id)
    if state.tailoring.status != "ready":
        raise Invalid("Wait until the edits are ready.")
    earlier = messages(db, owner, tailoring_id)[-12:]
    limits.one_at_a_time(db, owner)
    limits.check_messages(db, ai.settings, owner)
    asked = ChatMessage(owner_id=owner, tailoring_id=tailoring_id, role="user", content=question)
    db.add(asked)
    db.commit()
    try:
        answer = _answer(db, ai, owner, state, earlier, question)
    except Exception:
        db.rollback()
        db.delete(asked)  # a failed message doesn't use up the limit
        db.commit()
        raise
    reply = ChatMessage(owner_id=owner, tailoring_id=tailoring_id, role="assistant", content=answer)
    db.add(reply)
    db.commit()
    return reply


def _answer(db: Session, ai: AI, owner: UUID, state: tailoring.State, earlier: list[ChatMessage], question: str) -> str:
    chat = [{"role": "system", "content": f"{PROMPT}\n\n{_context(state)}"},
            *({"role": m.role, "content": m.content} for m in earlier), {"role": "user", "content": question}]
    proposed = 0
    for turn in range(3):
        message = ai.chat(db, owner, "assistant", chat, tools=[PROPOSE] if turn < 2 else None, max_tokens=1500)
        calls = message.get("tool_calls") or []
        if not calls:
            break
        chat.append({"role": "assistant", "content": message.get("content") or "", "tool_calls": calls})
        for call in calls:
            result = "That didn't work. Check the line's id and that the wording is different."
            try:
                arguments = json.loads(call["function"]["arguments"])
                proposal = tailoring.Proposal(requirement="", **{k: str(arguments[k]) for k in
                                                                 ("piece_id", "new_text", "reason")})
                if call["function"]["name"] == "propose_edit" and proposed < 5:
                    for edit in tailoring.add_edits(db, ai, state, [proposal], "assistant"):
                        proposed += 1
                        result = f"Added to the person's list. Check: {edit.check_status}. {'; '.join(edit.claims)}"
            except (ValueError, KeyError, TypeError):
                pass
            chat.append({"role": "tool", "tool_call_id": call.get("id", ""), "content": result})
    text = (message.get("content") or "").strip()
    return text or ("I added a suggestion to your edits." if proposed else "I couldn't answer that. Try asking another way.")
