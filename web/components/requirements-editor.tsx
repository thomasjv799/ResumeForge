"use client";
import { Trash2 } from "lucide-react";
import { useState } from "react";
import { call } from "@/lib/client";
import type { Job, Requirement } from "@/lib/types";
import { Problem, useAction } from "./ui";

type Row = { key: number; id?: string; text: string; keywords: string; required: boolean };
let nextKey = 0;
const toRow = (r: Partial<Requirement>): Row =>
  ({ key: nextKey++, id: r.id, text: r.text ?? "", keywords: (r.keywords ?? []).join(", "), required: r.required ?? true });

export function RequirementsEditor({ job, onSaved }: { job: Job; onSaved: (job: Job) => void }) {
  const [rows, setRows] = useState<Row[]>(() => (job.requirements ?? []).map(toRow));
  const { busy, problem, run } = useAction();
  const change = (key: number, part: Partial<Row>) => setRows(rows.map((row) => (row.key === key ? { ...row, ...part } : row)));
  const save = () => run("save", async () => onSaved(await call<Job>("PUT", `/jobs/${job.id}/requirements`, {
    requirements: rows.filter((row) => row.text.trim()).map(({ id, text, keywords, required }) =>
      ({ ...(id ? { id } : {}), text, required, keywords: keywords.split(",").map((k) => k.trim()).filter(Boolean) })),
  })));
  return (
    <form className="space-y-3" onSubmit={(event) => { event.preventDefault(); void save(); }}>
      <p className="text-xs text-muted">The score looks for the keywords in your resume. Separate them with commas, and use | between words that mean the same, such as Kubernetes|K8s.</p>
      <ul className="space-y-3">
        {rows.map((row, n) => (
          <li key={row.key} className="grid gap-2 rounded-lg border border-line p-3 sm:grid-cols-[1.4fr_1fr_auto_auto] sm:items-center">
            <input className="field" aria-label={`Requirement ${n + 1}`} value={row.text} maxLength={300} onChange={(e) => change(row.key, { text: e.target.value })} />
            <input className="field" aria-label={`Keywords for requirement ${n + 1}`} value={row.keywords} onChange={(e) => change(row.key, { keywords: e.target.value })} />
            <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={row.required} onChange={(e) => change(row.key, { required: e.target.checked })} />Required</label>
            <button type="button" className="btn btn-small" aria-label={`Remove requirement ${n + 1}`} onClick={() => setRows(rows.filter((r) => r.key !== row.key))}><Trash2 size={15} /></button>
          </li>
        ))}
      </ul>
      <Problem>{problem}</Problem>
      <div className="flex gap-2">
        <button type="button" className="btn" disabled={rows.length >= 30} onClick={() => setRows([...rows, toRow({})])}>Add a requirement</button>
        <button className="btn btn-primary" disabled={!!busy}>Save requirements</button>
      </div>
    </form>
  );
}
