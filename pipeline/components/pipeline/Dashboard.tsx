"use client";
import { useCallback, useEffect, useState } from "react";
import {
  ArrowRight,
  ArrowUpRight,
  BriefcaseBusiness,
  Check,
  FileText,
  LayoutGrid,
  List,
  Plus,
  Search,
  Send,
  Sparkles,
} from "lucide-react";
import type { PipelineItem } from "../../lib/pipeline/contracts";
import { statuses, statusLabels } from "../../lib/pipeline/contracts";
import { api, messageFor } from "../../lib/pipeline/client";
import { JobForm } from "./JobForm";
import { ApplicationBoard, StatusBadge } from "./ApplicationBoard";
export function Dashboard({
  mode,
}: {
  mode: "dashboard" | "jobs" | "applications";
}) {
  const [items, setItems] = useState<PipelineItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [adding, setAdding] = useState(false);
  const [query, setQuery] = useState("");
  const [filter, setFilter] = useState("all");
  const [view, setView] = useState<"list" | "board">("list");
  const [notice, setNotice] = useState("");
  const load = useCallback(async (signal?: AbortSignal) => {
    try {
      const data = await api<PipelineItem[]>("/api/applications", { signal });
      if (!signal?.aborted) {
        setItems(data);
        setError("");
      }
    } catch (error) {
      if (!signal?.aborted) setError(messageFor(error));
    } finally {
      if (!signal?.aborted) setLoading(false);
    }
  }, []);
  useEffect(() => {
    const controller = new AbortController();
    // State updates occur only after the asynchronous API response.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    void load(controller.signal);
    return () => controller.abort();
  }, [load]);
  const filtered = items.filter(
    ({ job, application }) =>
      (filter === "all" || application.status === filter) &&
      `${job.title} ${job.company} ${job.location}`
        .toLowerCase()
        .includes(query.toLowerCase()),
  );
  const counts = [
    items.length,
    items.filter((i) => i.application.status === "ready").length,
    items.filter((i) => i.application.status === "applied").length,
    items.filter((i) => i.application.status === "interviewing").length,
  ];
  return (
    <div>
      <div className="mb-8 flex flex-wrap items-end justify-between gap-5">
        <div>
          <p className="eyebrow mb-3 text-accent">
            {mode === "dashboard"
              ? "Your daily direction"
              : mode === "jobs"
                ? "The opportunities ahead"
                : "Every application, accounted for"}
          </p>
          <h1 className="text-3xl font-semibold tracking-[-1.2px] sm:text-[36px]">
            {mode === "dashboard"
              ? "Your next chapter, in motion."
              : mode === "jobs"
                ? "Find your next move."
                : "Keep the whole picture."}
          </h1>
          <p className="mt-3 text-sm leading-6 text-muted">
            {mode === "dashboard"
              ? "A clear place for every opportunity, from first look to final offer."
              : mode === "jobs"
                ? "Save an opening, prepare your resume, and take the next step."
                : "Know where you stand, what you sent, and what comes next."}
          </p>
        </div>
        <button className="btn-primary" onClick={() => setAdding(true)}>
          <Plus size={17} />
          Add job
        </button>
      </div>
      {adding && (
        <JobForm
          onCancel={() => setAdding(false)}
          onSaved={() => {
            setAdding(false);
            setNotice("Job saved to your workspace.");
            void load();
          }}
        />
      )}
      {mode === "dashboard" && (
        <>
          <div className="mb-7 grid grid-cols-2 gap-4 xl:grid-cols-4">
            {[
              [BriefcaseBusiness, "Saved opportunities"],
              [FileText, "Ready to apply"],
              [Send, "Awaiting a response"],
              [Sparkles, "In conversation"],
            ].map(([Icon, label], index) => {
              const Symbol = Icon as typeof BriefcaseBusiness;
              return (
                <div className="panel p-5" key={String(label)}>
                  <div className="flex items-center justify-between">
                    <span className="text-xs text-muted">{String(label)}</span>
                    <Symbol size={17} className="text-accent" />
                  </div>
                  <p className="mt-4 text-3xl font-semibold tracking-tight">
                    {loading ? "—" : counts[index]}
                  </p>
                  <p className="mt-2 text-[10px] text-muted">
                    {index === 0
                      ? "All jobs in your workspace"
                      : index === 1
                        ? "Prepared and waiting for you"
                        : index === 2
                          ? "Marked applied by you"
                          : "Applications at interview stage"}
                  </p>
                </div>
              );
            })}
          </div>
          <div className="mb-8 grid gap-4 xl:grid-cols-[1.35fr_1fr]">
            <section className="relative overflow-hidden rounded-xl bg-[#272237] p-6 text-white">
              <div className="relative z-10">
                <p className="eyebrow text-[#d0c2f6]">One step at a time</p>
                <h2 className="mt-3 text-xl font-medium tracking-tight">
                  A stronger application starts with your story.
                </h2>
                <p className="mt-3 max-w-lg text-xs leading-6 text-[#d0c9df]">
                  ResumeForge helps you understand your resume and edit a
                  separate copy. Save a version to the job when it’s ready.
                </p>
                <a
                  href="/resume"
                  className="mt-5 inline-flex min-h-10 items-center gap-2 rounded-lg bg-white px-4 text-xs font-semibold text-ink"
                >
                  Open Resume Generator
                  <ArrowRight size={14} />
                </a>
              </div>
            </section>
            <section className="panel p-6">
              <p className="eyebrow text-muted">Your workflow</p>
              <ol className="mt-5 space-y-4">
                {[
                  "Save an opportunity",
                  "Prepare a resume for that job",
                  "Apply, then record your progress",
                ].map((label, index) => (
                  <li key={label} className="flex items-center gap-3 text-xs">
                    <span className="grid size-6 place-items-center rounded-full bg-accent-soft text-[10px] font-semibold text-accent">
                      {index + 1}
                    </span>
                    {label}
                  </li>
                ))}
              </ol>
            </section>
          </div>
        </>
      )}
      <section aria-label="Saved opportunities">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
          <h2 className="text-lg font-semibold tracking-tight">
            {mode === "applications"
              ? "Your applications"
              : "Your opportunities"}{" "}
            <span className="ml-2 text-sm font-normal text-muted">
              {items.length}
            </span>
          </h2>
          <div className="flex gap-1 rounded-lg border border-line bg-white p-1">
            <button
              className={`grid size-9 place-items-center rounded ${view === "list" ? "bg-accent-soft text-accent" : "text-muted"}`}
              aria-label="List view"
              aria-pressed={view === "list"}
              onClick={() => setView("list")}
            >
              <List size={17} />
            </button>
            <button
              className={`grid size-9 place-items-center rounded ${view === "board" ? "bg-accent-soft text-accent" : "text-muted"}`}
              aria-label="Board view"
              aria-pressed={view === "board"}
              onClick={() => setView("board")}
            >
              <LayoutGrid size={17} />
            </button>
          </div>
        </div>
        <div className="mb-5 flex flex-wrap gap-3">
          <label className="flex min-w-48 flex-1 items-center gap-2 rounded-lg border border-line bg-white px-3">
            <Search size={16} className="text-muted" />
            <input
              aria-label="Search saved jobs"
              className="min-h-11 w-full bg-transparent text-sm outline-none"
              placeholder="Search role, company or location…"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
            />
          </label>
          <select
            className="field !w-auto"
            aria-label="Filter application status"
            value={filter}
            onChange={(e) => setFilter(e.target.value)}
          >
            <option value="all">All statuses</option>
            {statuses.map((status) => (
              <option value={status} key={status}>
                {statusLabels[status]}
              </option>
            ))}
          </select>
        </div>
        {error ? (
          <div className="panel p-6">
            <p role="alert" className="text-sm text-red-700">
              {error}
            </p>
            <button className="btn mt-4" onClick={() => void load()}>
              Retry loading jobs
            </button>
          </div>
        ) : loading ? (
          <p
            role="status"
            className="panel p-10 text-center text-sm text-muted"
          >
            Opening your pipeline…
          </p>
        ) : !items.length ? (
          <div className="panel px-5 py-14 text-center">
            <div className="mx-auto grid size-14 place-items-center rounded-2xl bg-accent-soft text-accent">
              <BriefcaseBusiness size={25} />
            </div>
            <h3 className="mt-5 text-lg font-semibold">
              Your next opportunity belongs here.
            </h3>
            <p className="mx-auto mt-2 max-w-sm text-sm leading-6 text-muted">
              Add a job you’re interested in. We’ll keep its resume, application
              date and progress together.
            </p>
            <button className="btn mt-6" onClick={() => setAdding(true)}>
              Add your first job
              <Plus size={16} />
            </button>
          </div>
        ) : !filtered.length ? (
          <p className="panel p-10 text-center text-sm text-muted">
            No jobs match these filters.
          </p>
        ) : view === "board" ? (
          <ApplicationBoard items={filtered} />
        ) : (
          <div className="panel overflow-hidden">
            <div className="hidden grid-cols-[2fr_1fr_1fr_28px] gap-5 border-b border-line bg-[#fafafd] px-6 py-3 text-[10px] font-medium tracking-wide text-muted uppercase md:grid">
              <span>Opportunity</span>
              <span>Status</span>
              <span>Applied on</span>
              <span />
            </div>
            {filtered.map(({ job, application }) => (
              <div
                key={job.id}
                className="grid items-center gap-3 border-b border-line px-6 py-5 last:border-0 md:grid-cols-[2fr_1fr_1fr_28px] md:gap-5"
              >
                <div className="flex min-w-0 items-center gap-3">
                  <span
                    aria-hidden="true"
                    className="grid size-10 shrink-0 place-items-center rounded-lg border border-line bg-canvas text-sm font-semibold text-accent"
                  >
                    {job.company.slice(0, 2).toUpperCase()}
                  </span>
                  <div className="min-w-0">
                    <a
                      href={`/jobs/${job.id}`}
                      className="block truncate text-sm font-semibold hover:text-accent"
                    >
                      {job.title}
                    </a>
                    <p className="mt-1 truncate text-xs text-muted">
                      {job.company}
                      {job.location ? ` · ${job.location}` : ""}
                    </p>
                  </div>
                </div>
                <div>
                  <StatusBadge status={application.status} />
                </div>
                <p className="text-xs text-muted">
                  {application.appliedOn ?? "Not recorded"}
                </p>
                <a
                  aria-label={`Open ${job.title} details`}
                  href={`/jobs/${job.id}`}
                  className="hidden text-muted hover:text-accent md:block"
                >
                  <ArrowUpRight size={19} />
                </a>
              </div>
            ))}
          </div>
        )}
      </section>
      <p
        role="status"
        className="mt-4 flex items-center gap-2 text-xs text-accent"
      >
        {notice && (
          <>
            <Check size={14} />
            {notice}
          </>
        )}
      </p>
      <p className="mt-5 text-[11px] leading-5 text-muted">
        Jobs are added by you. Automatic discovery from the last 48 hours is the
        next stage.
      </p>
    </div>
  );
}
