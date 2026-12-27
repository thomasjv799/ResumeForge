import type { Score, Tailoring } from "@/lib/types";

const STATUS = {
  met: ["Found", "bg-good-soft text-good"], partly: ["Partly", "bg-warn-soft text-warn"],
  missing: ["Not found", "bg-bad-soft text-bad"], unscored: ["Not scored", "bg-canvas text-muted"],
} as Record<string, [string, string]>;

function Value({ label, score }: { label: string; score: Score }) {
  return <div><dt className="text-xs text-muted">{label}</dt><dd className="text-2xl font-semibold tabular-nums">{score.value === null ? "–" : `${score.value}%`}</dd></div>;
}

/** Each requirement, whether the resume shows it, and the line that proves it. Goes inside a list. */
export function Evidence({ items, className }: { items: Score["evidence"]; className: string }) {
  return items.map(({ requirement, status, quote }) => (
    <li key={requirement.id} className={`text-sm ${className}`}>
      <div className="flex items-start justify-between gap-3">
        <span className="min-w-0 break-words">{requirement.text}{!requirement.required && <span className="text-muted"> (nice to have)</span>}</span>
        <span className={`badge ${STATUS[status][1]}`}>{STATUS[status][0]}</span>
      </div>
      {quote && <p className="mt-1 line-clamp-2 text-xs text-muted">“{quote}”</p>}
    </li>
  ));
}

export function ScorePanel({ tailoring }: { tailoring: Tailoring }) {
  return (
    <section className="panel overflow-hidden" aria-labelledby="match">
      <div className="border-b border-line p-5">
        <h2 id="match">Match with the posting</h2>
        <dl className="mt-3 flex gap-8" aria-live="polite">
          <Value label="Before" score={tailoring.before} /><Value label="With accepted edits" score={tailoring.after} />
        </dl>
        <p className="mt-3 text-xs text-muted">This counts the posting&apos;s keywords your resume shows. Required ones count double. It isn&apos;t a chance of being hired.</p>
      </div>
      <ul className="divide-y divide-line">
        <Evidence items={tailoring.after.evidence} className="px-5 py-3" />
        {!tailoring.after.evidence.length && <li className="px-5 py-4 text-sm text-muted">No keywords were found in this posting. You can add requirements on the job page.</li>}
      </ul>
    </section>
  );
}
