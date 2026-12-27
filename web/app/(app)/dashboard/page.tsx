import type { Metadata } from "next";
import Link from "next/link";
import { TailoringList } from "@/components/tailoring-list";
import { PageHeader, StatusBadge } from "@/components/ui";
import { load } from "@/lib/api";
import type { Job, Resume, TailoringSummary } from "@/lib/types";

export const metadata: Metadata = { title: "Dashboard" };

export default async function Dashboard() {
  const [jobs, resumes, tailorings] = await Promise.all([
    load<Job[]>("/jobs"), load<Resume[]>("/resumes"), load<TailoringSummary[]>("/tailorings"),
  ]);
  const count = (...statuses: Job["status"][]) => jobs.filter((job) => statuses.includes(job.status)).length;
  const steps = [
    { done: resumes.length > 0, label: "Add your resume", href: "/resumes" },
    { done: jobs.length > 0, label: "Save a job", href: "/jobs/new" },
    { done: tailorings.length > 0, label: "Tailor the resume to it", href: "/tailorings/new" },
  ];
  const next = steps.find((step) => !step.done);
  return (
    <>
      <PageHeader title="Dashboard" action={<Link href="/tailorings/new" className="btn btn-primary">Tailor a resume</Link>} />
      {next && (
        <section className="panel mb-6 p-5" aria-labelledby="start">
          <h2 id="start">Get started</h2>
          <ol className="mt-3 space-y-2 text-sm">
            {steps.map((step, n) => (
              <li key={step.href} className="flex items-center gap-3">
                <span className={`grid size-6 place-items-center rounded-full text-xs font-semibold ${step.done ? "bg-good-soft text-good" : "bg-accent-soft text-accent"}`} aria-hidden>
                  {step.done ? "✓" : n + 1}
                </span>
                {step.done ? <span className="text-muted">{step.label} <span className="sr-only">(done)</span></span>
                  : <Link href={step.href} className={step === next ? "link" : "hover:underline"}>{step.label}</Link>}
              </li>
            ))}
          </ol>
        </section>
      )}
      <dl className="panel mb-6 grid grid-cols-2 divide-line max-sm:divide-y sm:grid-cols-4 sm:divide-x">
        {([["To apply", count("saved", "preparing", "ready")], ["Applied", count("applied")],
           ["Interviewing", count("interviewing")], ["Selected", count("selected")]] as const).map(([label, value]) => (
          <div key={label} className="px-5 py-4">
            <dt className="text-sm text-muted">{label}</dt>
            <dd className="mt-1 text-2xl font-semibold tabular-nums">{value}</dd>
          </div>
        ))}
      </dl>
      <div className="grid gap-6 xl:grid-cols-2">
        <section className="panel overflow-hidden" aria-labelledby="recent-jobs">
          <div className="flex items-center justify-between border-b border-line px-5 py-3.5">
            <h2 id="recent-jobs">Recent jobs</h2><Link href="/jobs" className="link text-sm">All jobs</Link>
          </div>
          {jobs.length === 0 && <p className="px-5 py-8 text-sm text-muted">Jobs you save show up here.</p>}
          <ul className="divide-y divide-line">
            {jobs.slice(0, 6).map((job) => (
              <li key={job.id}>
                <Link href={`/jobs/${job.id}`} className="flex items-center justify-between gap-4 px-5 py-3.5 hover:bg-canvas">
                  <span className="min-w-0">
                    <span className="block truncate text-sm font-medium">{job.title}</span>
                    <span className="block truncate text-xs text-muted">{job.company}</span>
                  </span>
                  <StatusBadge status={job.status} />
                </Link>
              </li>
            ))}
          </ul>
        </section>
        <section className="panel overflow-hidden" aria-labelledby="recent-tailorings">
          <div className="flex items-center justify-between border-b border-line px-5 py-3.5">
            <h2 id="recent-tailorings">Recent tailorings</h2><Link href="/tailorings" className="link text-sm">All tailorings</Link>
          </div>
          {tailorings.length === 0 && <p className="px-5 py-8 text-sm text-muted">Resumes you tailor show up here.</p>}
          <TailoringList items={tailorings.slice(0, 6)} />
        </section>
      </div>
    </>
  );
}
