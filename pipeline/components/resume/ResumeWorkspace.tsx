"use client";
import { useCallback, useEffect, useState } from "react";
import { ArrowLeft, ArrowRight, Download, FileText } from "lucide-react";
import type { Job, ResumeVersion } from "../../lib/pipeline/contracts";
import { api, messageFor } from "../../lib/pipeline/client";
import { ResumeIntake } from "./ResumeIntake";
import { downloadText } from "./download";
export function ResumeWorkspace({ jobId }: { jobId?: string }) {
  const [job, setJob] = useState<Job | undefined>();
  const [jobs, setJobs] = useState<Job[]>([]);
  const [versions, setVersions] = useState<ResumeVersion[]>([]);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);
  const [opened, setOpened] = useState<ResumeVersion | null>(null);
  const load = useCallback(
    async (signal?: AbortSignal) => {
      try {
        if (jobId) {
          const [job, versions] = await Promise.all([
            api<Job>(`/api/jobs/${jobId}`, { signal }),
            api<ResumeVersion[]>(`/api/jobs/${jobId}/resumes`, { signal }),
          ]);
          if (!signal?.aborted) {
            setJob(job);
            setVersions(versions);
            setError("");
          }
        } else {
          const jobs = await api<Job[]>("/api/jobs", { signal });
          if (!signal?.aborted) {
            setJobs(jobs);
            setError("");
          }
        }
      } catch (error) {
        if (!signal?.aborted) setError(messageFor(error));
      } finally {
        if (!signal?.aborted) setLoading(false);
      }
    },
    [jobId],
  );
  useEffect(() => {
    const controller = new AbortController();
    // State updates occur only after the asynchronous API response.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    void load(controller.signal);
    return () => controller.abort();
  }, [load]);
  if (loading)
    return (
      <p role="status" className="panel p-8 text-muted">
        Opening ResumeForge…
      </p>
    );
  if (error && !job)
    return (
      <div className="panel p-7">
        <p role="alert" className="text-red-700">
          {error}
        </p>
        <button className="btn mt-4" onClick={() => void load()}>
          Retry
        </button>
      </div>
    );
  return (
    <div>
      {job && (
        <a
          href={`/jobs/${job.id}`}
          className="mb-5 inline-flex min-h-10 items-center gap-2 text-xs text-muted"
        >
          <ArrowLeft size={14} />
          Back to {job.company}
        </a>
      )}
      <div className="mb-7">
        <p className="eyebrow mb-3 text-accent">
          ResumeForge / Resume Generator
        </p>
        <h1 className="text-3xl font-semibold tracking-tight">
          {job
            ? "A resume for your next move."
            : "Start with the story you already have."}
        </h1>
        <p className="mt-3 text-sm leading-6 text-muted">
          {job
            ? `${job.title} · ${job.company}`
            : "Choose an opportunity to save a resume version to it, or explore the editor below."}
        </p>
      </div>
      {!job && (
        <section className="panel mb-7 p-5">
          <h2 className="mb-4 text-sm font-semibold">Choose a saved job</h2>
          {jobs.length ? (
            <div className="grid gap-3 md:grid-cols-2">
              {jobs.map((job) => (
                <a
                  key={job.id}
                  href={`/jobs/${job.id}/resume`}
                  className="flex items-center justify-between gap-3 rounded-lg border border-line p-4 text-sm hover:border-accent"
                >
                  <span>
                    <strong className="block font-medium">{job.title}</strong>
                    <span className="mt-1 block text-xs text-muted">
                      {job.company}
                    </span>
                  </span>
                  <ArrowRight size={15} />
                </a>
              ))}
            </div>
          ) : (
            <p className="text-sm text-muted">
              No jobs saved yet.{" "}
              <a href="/jobs" className="font-medium text-accent underline">
                Add your first opportunity
              </a>{" "}
              to keep its resume and application together.
            </p>
          )}
        </section>
      )}
      <ResumeIntake job={job} onSaved={() => void load()} />
      {job && (
        <section className="panel mt-7 p-6">
          <h2 className="font-semibold">Saved versions for this job</h2>
          <p className="mt-2 text-xs leading-6 text-muted">
            Each save keeps both the original and approved text. Select the
            version you submitted from the application page.
          </p>
          {!versions.length ? (
            <p className="mt-5 text-sm text-muted">
              Your first saved version will appear here.
            </p>
          ) : (
            <ul className="mt-5 divide-y divide-line">
              {versions.map((version, index) => (
                <li
                  key={version.id}
                  className="flex flex-wrap items-center justify-between gap-3 py-4"
                >
                  <div className="flex min-w-0 gap-3">
                    <FileText size={19} className="mt-1 shrink-0 text-accent" />
                    <div className="min-w-0">
                      <button
                        onClick={() => setOpened(version)}
                        className="max-w-full truncate text-sm font-medium text-accent underline underline-offset-4"
                      >
                        Version {versions.length - index} · {version.fileName}
                      </button>
                      <p className="mt-1 text-[11px] text-muted">
                        {new Date(version.createdAt).toLocaleString()}
                      </p>
                    </div>
                  </div>
                  <button
                    className="btn"
                    onClick={() =>
                      downloadText(
                        version.approvedText,
                        version.fileName.replace(/\.(docx|txt)$/i, "") +
                          "-approved.txt",
                      )
                    }
                  >
                    <Download size={14} />
                    Download text
                  </button>
                </li>
              ))}
            </ul>
          )}
          {error && (
            <p role="alert" className="mt-4 text-sm text-red-700">
              {error}
            </p>
          )}
        </section>
      )}
      {opened && (
        <section className="panel mt-5 p-6">
          <div className="mb-5 flex justify-between gap-3">
            <h2 className="font-semibold">Saved version · {opened.fileName}</h2>
            <button className="btn" onClick={() => setOpened(null)}>
              Close preview
            </button>
          </div>
          <div className="grid gap-5 md:grid-cols-2">
            <div>
              <h3 className="mb-3 text-xs font-semibold text-muted">
                Original text
              </h3>
              <pre className="max-h-96 overflow-auto font-sans text-sm leading-6 whitespace-pre-wrap break-words">
                {opened.originalText}
              </pre>
            </div>
            <div>
              <h3 className="mb-3 text-xs font-semibold text-accent">
                Approved text
              </h3>
              <pre className="max-h-96 overflow-auto font-sans text-sm leading-6 whitespace-pre-wrap break-words">
                {opened.approvedText}
              </pre>
            </div>
          </div>
        </section>
      )}
    </div>
  );
}
