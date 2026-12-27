"use client";
import Link from "next/link";
import { useEffect, useState } from "react";
import { call, explain } from "@/lib/client";
import type { JobDetail, Match } from "@/lib/types";
import { Evidence } from "./score-panel";
import { Problem } from "./ui";

/** How well a resume fits a job, before tailoring. It's free, so it runs as soon as both are chosen. */
export function MatchCheck({ resumeId, jobId, revision = 0, onJobPage = false }: {
  resumeId: string; jobId: string; revision?: number; onJobPage?: boolean;
}) {
  const path = `/jobs/${jobId}/match?resume_id=${resumeId}`;
  const key = `${path} ${revision}`;
  const [answer, setAnswer] = useState<{ key: string; match?: Match; problem?: string } | null>(null);
  useEffect(() => {
    let current = true;
    call<Match>("GET", path).then(
      (match) => { if (current) setAnswer({ key, match }); },
      (error) => { if (current) setAnswer({ key, problem: explain(error) }); });
    return () => { current = false; };
  }, [path, key]);
  const { match, problem } = answer?.key === key ? answer : {};
  return (
    <div aria-live="polite">
      {!match && !problem && <p className="text-sm text-muted">Checking the match…</p>}
      <Problem>{problem}</Problem>
      {match && match.score.value === null && (
        <p className="text-sm text-muted">We couldn&apos;t find anything to score in this posting. Add what the job asks for {onJobPage
          ? "under “What the job asks for”" : <>on the <Link className="link" href={`/jobs/${jobId}`}>job page</Link></>}.</p>
      )}
      {match && match.score.value !== null && (
        <>
          <p><span className="text-2xl font-semibold tabular-nums">{match.score.value}%</span> <span className="text-sm text-muted">match, using version {match.version.number}</span></p>
          <p className="mt-2 text-xs text-muted">
            {match.estimate && "This is a quick estimate from skills named in the posting. It can miss things like years of experience. "}
            Required items count double. It isn&apos;t a chance of being hired.
          </p>
          <ul className="mt-3 divide-y divide-line border-t border-line"><Evidence items={match.score.evidence} className="py-3" /></ul>
        </>
      )}
    </div>
  );
}

/** The job page's panel, where the person picks which resume to check. */
export function JobMatch({ job, versions }: { job: JobDetail["job"]; versions: JobDetail["versions"] }) {
  const resumes = [...new Map(versions.map((v) => [v.resume_id, v.resume_name]))];
  const [chosen, setChosen] = useState("");
  const resumeId = resumes.find(([id]) => id === chosen)?.[0] ?? resumes[0]?.[0];
  return (
    <section className="panel p-5" aria-labelledby="job-match">
      <h2 id="job-match">Match with your resume</h2>
      <div className="mt-3">
        {!job.description.trim() ? <p className="text-sm text-muted">Choose Edit and paste the posting to see how well your resume fits.</p>
          : !resumeId ? <p className="text-sm text-muted">Add a resume, or finish checking the one you imported, to see how well it fits. <Link className="link" href="/resumes">Go to resumes</Link></p>
            : (
              <div className="space-y-4">
                <div>
                  <label className="label" htmlFor="match-resume">Resume to check</label>
                  <select id="match-resume" className="field" value={resumeId} onChange={(e) => setChosen(e.target.value)}>
                    {resumes.map(([id, name]) => <option key={id} value={id}>{name}</option>)}
                  </select>
                </div>
                <MatchCheck resumeId={resumeId} jobId={job.id} revision={job.revision} onJobPage />
              </div>
            )}
      </div>
    </section>
  );
}
