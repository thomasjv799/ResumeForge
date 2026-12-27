"use client";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { call } from "@/lib/client";
import type { Job, Me, Resume, Tailoring } from "@/lib/types";
import { MatchCheck } from "./match";
import { Problem, useAction } from "./ui";
import { ResetTime } from "./when";

export function NewTailoring({ me, jobs, resumes, job, resume }: { me: Me; jobs: Job[]; resumes: Resume[]; job?: string; resume?: string }) {
  const router = useRouter();
  const ready = resumes.filter((r) => r.confirmed);
  const [resumeId, setResumeId] = useState(ready.find((r) => r.id === resume)?.id ?? ready[0]?.id ?? "");
  const [jobId, setJobId] = useState(jobs.find((j) => j.id === job)?.id ?? "");
  const { busy, problem, run } = useAction();
  const chosen = jobs.find((j) => j.id === jobId);
  const left = Math.max(0, me.tailorings_limit - me.tailorings_used);
  const start = () => run("start", async () => {
    const made = await call<Tailoring>("POST", "/tailorings", { resume_id: resumeId, job_id: jobId });
    router.push(`/tailorings/${made.id}`);
    router.refresh();
  });
  return (
    <form className="panel space-y-5 p-5 sm:p-6" onSubmit={(event) => { event.preventDefault(); void start(); }}>
      <div>
        <label className="label" htmlFor="resume">Resume</label>
        {ready.length ? (
          <select id="resume" className="field" required value={resumeId} onChange={(e) => setResumeId(e.target.value)}>
            {ready.map((r) => <option key={r.id} value={r.id}>{r.name}</option>)}
          </select>
        ) : <p className="text-sm text-muted">{resumes.length ? "Finish checking your imported resume first. " : "You need a resume first. "}<Link className="link" href="/resumes">Go to resumes</Link></p>}
      </div>
      <div>
        <label className="label" htmlFor="job">Job</label>
        {jobs.length ? (
          <select id="job" className="field" required value={jobId} onChange={(e) => setJobId(e.target.value)}>
            <option value="" disabled>Choose a job</option>
            {jobs.map((j) => <option key={j.id} value={j.id}>{j.title}, {j.company}</option>)}
          </select>
        ) : <p className="text-sm text-muted">You need a saved job first. <Link className="link" href="/jobs/new">Add a job</Link></p>}
        {chosen && !chosen.description && <p className="mt-2 text-sm text-warn">This job has no description. <Link className="link" href={`/jobs/${chosen.id}`}>Add it first</Link></p>}
      </div>
      {resumeId && chosen?.description && (
        <section aria-labelledby="match" className="rounded-lg border border-line p-4">
          <h2 id="match" className="mb-2">Match before tailoring</h2>
          <MatchCheck resumeId={resumeId} jobId={chosen.id} revision={chosen.revision} />
        </section>
      )}
      <Problem>{problem}</Problem>
      <div className="flex flex-wrap items-center gap-4">
        <button className="btn btn-primary" disabled={!!busy || !resumeId || !chosen?.description || left === 0}>{busy ? "Starting…" : "Start tailoring"}</button>
        <p className="text-sm text-muted">
          {left ? `${left} of ${me.tailorings_limit} left today` : <>You&apos;ve used today&apos;s {me.tailorings_limit}. More at <ResetTime at={me.resets_at} />. Your saved work stays open.</>}
        </p>
      </div>
    </form>
  );
}
