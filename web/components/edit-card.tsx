"use client";
import { Check, CircleHelp, ShieldCheck, TriangleAlert, X } from "lucide-react";
import { useState } from "react";
import { changes } from "@/lib/format";
import type { Edit } from "@/lib/types";
import { Problem, useAction } from "./ui";

const CHECKS = {
  passed: { label: "No new claims found", look: "bg-good-soft text-good", Icon: ShieldCheck },
  confirmed: { label: "You confirmed this", look: "bg-good-soft text-good", Icon: ShieldCheck },
  unverified: { label: "Not fully checked", look: "bg-info-soft text-info", Icon: CircleHelp },
  flagged: { label: "Changes a claim", look: "bg-warn-soft text-warn", Icon: TriangleAlert },
};
const AUTHORS = { ai: "AI", rules: "Simple rules", assistant: "Assistant", connector: "Connected AI app", person: "You" };

export type EditActions = {
  decide: (edit: Edit, decision: Edit["decision"]) => Promise<void>;
  confirm: (edit: Edit) => Promise<void>;
  rewrite: (edit: Edit, text: string) => Promise<void>;
};

export function EditCard({ edit, section, locked, actions }: { edit: Edit; section?: string; locked: boolean; actions: EditActions }) {
  const [writing, setWriting] = useState<string | null>(null);
  const { busy, problem, run } = useAction();
  const check = CHECKS[edit.check_status];
  const edge = edit.decision === "accepted" ? "border-good" : "border-line";
  return (
    <article className={`rounded-xl border bg-white p-4 sm:p-5 ${edge} ${edit.decision === "rejected" ? "opacity-70" : ""}`} aria-label={`Edit to ${section || "your resume"}`}>
      <div className="flex flex-wrap items-center gap-2 text-xs text-muted">
        <span className={`badge ${check.look}`}><check.Icon size={13} aria-hidden />{check.label}</span>
        {section && <span>{section}</span>}
        <span className="ml-auto">{AUTHORS[edit.author]}</span>
      </div>
      {writing === null ? (
        <p className="mt-3 text-sm leading-6 break-words">
          {changes(edit.old_text, edit.new_text).map((part, n) =>
            part.kind === "same" ? <span key={n}>{part.text}</span>
              : part.kind === "gone" ? <del key={n} className="mr-1 bg-bad-soft text-bad">{part.text}</del>
                : <ins key={n} className="bg-good-soft text-good no-underline">{part.text}</ins>)}
        </p>
      ) : (
        <form className="mt-3 space-y-2" onSubmit={(e) => { e.preventDefault(); void run("write", async () => { await actions.rewrite(edit, writing); setWriting(null); }); }}>
          <label className="label" htmlFor={`w-${edit.id}`}>Your wording</label>
          <textarea id={`w-${edit.id}`} className="field" rows={3} required maxLength={1000} value={writing} onChange={(e) => setWriting(e.target.value)} />
          <div className="flex gap-2">
            <button className="btn btn-primary btn-small" disabled={!!busy}>Check and save</button>
            <button type="button" className="btn btn-small" onClick={() => setWriting(null)}>Cancel</button>
          </div>
        </form>
      )}
      {edit.reason && <p className="mt-2 text-sm text-muted">{edit.reason}{edit.requirement && ` For: ${edit.requirement}.`}</p>}
      {edit.check_status === "flagged" && edit.claims.length > 0 && (
        <div className="mt-3 rounded-lg bg-warn-soft px-3 py-2.5 text-sm text-warn">
          <p className="font-medium">This changes what you claim:</p>
          <ul className="mt-1 list-disc pl-5">{edit.claims.map((claim) => <li key={claim}>{claim}</li>)}</ul>
        </div>
      )}
      {edit.check_status === "unverified" && <p className="mt-2 text-xs text-muted">The AI check didn&apos;t run, so read this one carefully.</p>}
      <div className="mt-3"><Problem>{problem}</Problem></div>
      {!locked && writing === null && (
        <div className="mt-3 flex flex-wrap gap-2">
          {edit.check_status === "flagged"
            ? <button type="button" className="btn btn-small" disabled={!!busy} onClick={() => run("confirm", () => actions.confirm(edit))}>This is true, use it</button>
            : <button type="button" className={`btn btn-small ${edit.decision === "accepted" ? "btn-primary" : ""}`} disabled={!!busy} aria-pressed={edit.decision === "accepted"}
                onClick={() => run("accept", () => actions.decide(edit, edit.decision === "accepted" ? "pending" : "accepted"))}><Check size={14} aria-hidden />{edit.decision === "accepted" ? "Accepted" : "Accept"}</button>}
          <button type="button" className="btn btn-small" disabled={!!busy} aria-pressed={edit.decision === "rejected"}
            onClick={() => run("reject", () => actions.decide(edit, edit.decision === "rejected" ? "pending" : "rejected"))}><X size={14} aria-hidden />{edit.decision === "rejected" ? "Rejected" : "Reject"}</button>
          <button type="button" className="btn btn-small" disabled={!!busy} onClick={() => setWriting(edit.new_text)}>Reword</button>
        </div>
      )}
    </article>
  );
}
