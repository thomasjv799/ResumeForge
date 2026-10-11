"use client";
import { useCallback, useEffect, useState } from "react";
import {
  ArrowLeft,
  ArrowUpRight,
  FileText,
  MapPin,
  Trash2,
} from "lucide-react";
import {
  statusLabels,
  type Job,
  type Application,
  type StatusEvent,
  type ResumeVersion,
} from "../../lib/pipeline/contracts";
import { api, messageFor } from "../../lib/pipeline/client";
import { StatusBadge } from "./ApplicationBoard";
import { StatusEditor } from "./StatusEditor";
export function JobDetail({ jobId }: { jobId: string }) {
  const [data, setData] = useState<{
    job: Job;
    application: Application;
    events: StatusEvent[];
    versions: ResumeVersion[];
  } | null>(null);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [deleting, setDeleting] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const load = useCallback(
    async (signal?: AbortSignal) => {
      try {
        const [job, detail, versions] = await Promise.all([
          api<Job>(`/api/jobs/${jobId}`, { signal }),
          api<{ application: Application; events: StatusEvent[] }>(
            `/api/jobs/${jobId}/application`,
            { signal },
          ),
          api<ResumeVersion[]>(`/api/jobs/${jobId}/resumes`, { signal }),
        ]);
        if (!signal?.aborted) {
          setData({ job, ...detail, versions });
          setError("");
        }
      } catch (error) {
        if (!signal?.aborted) setError(messageFor(error));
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
  if (!data)
    return (
      <div className="panel p-8">
        {error ? (
          <>
            <p role="alert" className="text-red-700">
              {error}
            </p>
            <button className="btn mt-4" onClick={() => void load()}>
              Retry
            </button>
          </>
        ) : (
          <p role="status" className="text-muted">
            Opening this opportunity…
          </p>
        )}
      </div>
    );
  const { job, application, events } = data;
  return (
    <div>
      <a
        href="/jobs"
        className="mb-6 inline-flex min-h-10 items-center gap-2 text-xs text-muted hover:text-accent"
      >
        <ArrowLeft size={14} />
        All opportunities
      </a>
      <div className="mb-7 flex flex-wrap items-start justify-between gap-5">
        <div>
          <p className="eyebrow mb-3 text-accent">{job.company}</p>
          <h1 className="max-w-3xl text-3xl leading-tight font-semibold tracking-tight break-words sm:text-4xl">
            {job.title}
          </h1>
          <p className="mt-3 flex items-center gap-1.5 text-xs text-muted">
            <MapPin size={14} />
            {job.location || "Location not specified"}
          </p>
        </div>
        <StatusBadge status={application.status} />
      </div>
      <div className="mb-7 flex flex-wrap gap-3">
        <a
          className="btn-primary"
          href={job.applyUrl}
          target="_blank"
          rel="noopener noreferrer"
        >
          Open application
          <ArrowUpRight size={16} />
        </a>
        <a className="btn" href={`/jobs/${job.id}/resume`}>
          <FileText size={16} />
          Prepare resume
        </a>
      </div>
      <p className="mb-7 text-xs text-muted">
        Opening the link leaves your status unchanged. Mark it applied after you
        submit.
      </p>
      {error && (
        <p role="alert" className="mb-4 text-sm text-red-700">
          {error}
        </p>
      )}
      <p role="status" className="mb-4 text-sm text-accent">
        {notice}
      </p>
      <div className="grid items-start gap-6 xl:grid-cols-[1.2fr_1fr]">
        <div className="space-y-5">
          <section className="panel p-6">
            <h2 className="mb-5 font-semibold">About this opportunity</h2>
            <p className="text-sm leading-7 whitespace-pre-wrap break-words text-muted">
              {job.description ||
                "No description added. The application link takes you to the employer’s posting."}
            </p>
          </section>
          <section className="panel p-6">
            <h2 className="mb-5 font-semibold">Application history</h2>
            <ol className="space-y-5">
              {events.map((event) => (
                <li key={event.id} className="flex gap-3">
                  <span className="mt-1 size-2 shrink-0 rounded-full bg-accent" />
                  <div>
                    <p className="text-sm">
                      {event.from ? `${statusLabels[event.from]} → ` : ""}
                      {statusLabels[event.to]}
                    </p>
                    <time
                      dateTime={event.createdAt}
                      className="mt-1 block text-[11px] text-muted"
                    >
                      {new Date(event.createdAt).toLocaleString()}
                    </time>
                  </div>
                </li>
              ))}
            </ol>
          </section>
          <div className="py-3">
            {confirmDelete ? (
              <div className="rounded-xl border border-red-200 bg-red-50 p-5">
                <p className="text-sm text-red-800">
                  Delete this job, its history and saved resume text? This
                  cannot be undone.
                </p>
                <div className="mt-4 flex gap-2">
                  <button
                    className="btn text-red-700"
                    disabled={deleting}
                    onClick={async () => {
                      setDeleting(true);
                      try {
                        await api(`/api/jobs/${job.id}`, {
                          method: "DELETE",
                          body: JSON.stringify({
                            expectedRevision: job.revision,
                          }),
                        });
                        window.location.assign("/jobs");
                      } catch (error) {
                        setError(messageFor(error));
                        setDeleting(false);
                      }
                    }}
                  >
                    {deleting ? "Deleting…" : "Delete permanently"}
                  </button>
                  <button
                    className="btn"
                    disabled={deleting}
                    onClick={() => setConfirmDelete(false)}
                  >
                    Keep job
                  </button>
                </div>
              </div>
            ) : (
              <button
                className="flex min-h-11 items-center gap-2 text-xs text-muted hover:text-red-700"
                onClick={() => setConfirmDelete(true)}
              >
                <Trash2 size={14} />
                Delete opportunity
              </button>
            )}
          </div>
        </div>
        <StatusEditor
          key={application.revision}
          jobId={job.id}
          application={application}
          versions={data.versions}
          onSaved={() => {
            setNotice("Progress saved.");
            void load();
          }}
          onRefresh={() => void load()}
        />
      </div>
    </div>
  );
}
