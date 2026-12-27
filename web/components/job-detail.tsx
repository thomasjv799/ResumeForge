"use client";
import { ExternalLink } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { call } from "@/lib/client";
import { STATUSES, type Job, type JobDetail as Detail, type Status } from "@/lib/types";
import { JobForm } from "./job-form";
import { JobMatch } from "./match";
import { RequirementsEditor } from "./requirements-editor";
import { TailoringList } from "./tailoring-list";
import { When } from "./when";
import { ConfirmButton, Dialog, PageHeader, Problem, StatusBadge, useAction } from "./ui";

function Application({ detail, job, onSaved }: { detail: Detail; job: Job; onSaved: (job: Job) => void }) {
  const [status, setStatus] = useState<Status>(job.status);
  const [appliedOn, setAppliedOn] = useState(job.applied_on ?? "");
  const [notes, setNotes] = useState(job.notes);
  const [sent, setSent] = useState(job.submitted_version_id ?? "");
  const [saved, setSaved] = useState(false);
  const { busy, problem, run } = useAction();
  const save = () => run("save", async () => {
    setSaved(false);
    onSaved(await call<Job>("PATCH", `/jobs/${job.id}/application`, {
      revision: job.revision, status, applied_on: appliedOn || null, notes, submitted_version_id: sent || null,
    }));
    setSaved(true);
  });
  return (
    <form className="panel space-y-4 p-5" onChange={() => setSaved(false)} onSubmit={(event) => { event.preventDefault(); void save(); }}>
      <h2>Application</h2>
      <div>
        <label className="label" htmlFor="status">Status</label>
        <select id="status" className="field" value={status} onChange={(e) => setStatus(e.target.value as Status)}>
          {Object.entries(STATUSES).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
        </select>
      </div>
      <div>
        <label className="label" htmlFor="applied-on">Date you applied</label>
        <input id="applied-on" type="date" className="field" value={appliedOn} required={status === "applied"} onChange={(e) => setAppliedOn(e.target.value)} />
      </div>
      <div>
        <label className="label" htmlFor="sent">Resume you sent</label>
        <select id="sent" className="field" value={sent} onChange={(e) => setSent(e.target.value)}>
          <option value="">Not recorded</option>
          {detail.versions.map((v) => (
            <option key={v.id} value={v.id}>{v.resume_name}, version {v.number}{v.job_id === job.id ? " (made for this job)" : ""}</option>
          ))}
        </select>
      </div>
      <div>
        <label className="label" htmlFor="notes">Notes</label>
        <textarea id="notes" className="field" rows={4} value={notes} onChange={(e) => setNotes(e.target.value)} />
      </div>
      <Problem>{problem}</Problem>
      <div className="flex items-center gap-3">
        <button className="btn btn-primary" disabled={!!busy}>Save</button>
        <span role="status" className="text-sm text-good">{saved && "Saved"}</span>
      </div>
    </form>
  );
}

export function JobDetail({ detail }: { detail: Detail }) {
  const router = useRouter();
  const [job, setJob] = useState(detail.job);
  const [editing, setEditing] = useState<"job" | "requirements" | null>(null);
  const saved = (next: Job) => { setJob(next); setEditing(null); router.refresh(); };
  return (
    <>
      <PageHeader title={job.title} action={<>
        <button type="button" className="btn" onClick={() => setEditing("job")}>Edit</button>
        <ConfirmButton label="Delete" title="Delete this job?" confirm="Delete job"
          onConfirm={async () => { await call("DELETE", `/jobs/${job.id}`); router.push("/jobs"); router.refresh(); }}>
          Its history and tailorings are deleted too. Resume versions you saved are kept. This can&apos;t be undone.
        </ConfirmButton>
        <Link href={`/tailorings/new?job=${job.id}`} className="btn btn-primary">Tailor a resume</Link>
      </>}>
        <span className="flex flex-wrap items-center gap-x-3 gap-y-1">
          {job.company}{job.location && `, ${job.location}`} <StatusBadge status={job.status} />
          {job.apply_url && <a className="link inline-flex items-center gap-1" href={job.apply_url} target="_blank" rel="noopener noreferrer">Open posting <ExternalLink size={13} aria-hidden /></a>}
        </span>
      </PageHeader>
      <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,1fr)_340px]">
        <div className="space-y-6">
          <JobMatch job={job} versions={detail.versions} />
          {detail.tailorings.length > 0 && (
            <section className="panel overflow-hidden"><h2 className="border-b border-line px-5 py-3.5">Tailorings</h2><TailoringList items={detail.tailorings} /></section>
          )}
          <section className="panel p-5">
            <div className="flex items-center justify-between gap-3">
              <h2>What the job asks for</h2>
              {editing !== "requirements" && <button type="button" className="link text-sm" onClick={() => setEditing("requirements")}>Edit</button>}
            </div>
            <div className="mt-3">
              {editing === "requirements" ? <RequirementsEditor job={job} onSaved={saved} />
                : job.requirements?.length ? (
                  <ul className="flex flex-wrap gap-2">
                    {job.requirements.map((r) => <li key={r.id} className="rounded-lg border border-line px-2.5 py-1 text-sm">{r.text}{!r.required && <span className="text-muted"> (nice to have)</span>}</li>)}
                  </ul>
                ) : <p className="text-sm text-muted">Tailoring reads these from the description. You can also add them yourself.</p>}
            </div>
          </section>
          <section className="panel p-5">
            <h2>Job description</h2>
            {job.description ? <p className="mt-3 text-sm leading-6 break-words whitespace-pre-wrap">{job.description}</p>
              : <p className="mt-3 text-sm text-muted">No description yet. Choose Edit and paste the posting so you can tailor to it.</p>}
          </section>
        </div>
        <div className="space-y-6">
          <Application detail={detail} job={job} onSaved={saved} />
          <section className="panel p-5">
            <h2>History</h2>
            <ol className="mt-3 space-y-2 text-sm">
              {detail.history.map((event) => (
                <li key={event.id} className="flex justify-between gap-3"><span>{STATUSES[event.to_status]}</span><span className="text-muted"><When at={event.created_at} /></span></li>
              ))}
            </ol>
          </section>
        </div>
      </div>
      <Dialog title="Edit job" open={editing === "job"} onClose={() => setEditing(null)}><JobForm job={job} onSaved={saved} /></Dialog>
    </>
  );
}
