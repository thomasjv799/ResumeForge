"use client";
import Link from "next/link";
import { useState } from "react";
import { day } from "@/lib/format";
import { STATUSES, type Job, type Status } from "@/lib/types";
import { StatusBadge } from "./ui";
import { When } from "./when";

function Board({ jobs }: { jobs: Job[] }) {
  return (
    <div className="-mx-5 flex snap-x scroll-px-5 gap-3 overflow-x-auto px-5 pb-4 sm:-mx-8 sm:scroll-px-8 sm:px-8" tabIndex={0} role="region" aria-label="Jobs by status">
      {(Object.keys(STATUSES) as Status[]).map((status) => {
        const here = jobs.filter((job) => job.status === status);
        return (
          <section key={status} className="w-64 shrink-0 snap-start rounded-xl bg-[#ebebf1] p-3" aria-label={STATUSES[status]}>
            <h2 className="mb-3 flex justify-between px-1 text-sm">{STATUSES[status]} <span className="font-normal text-muted">{here.length}</span></h2>
            <ul className="space-y-2">
              {here.map((job) => (
                <li key={job.id}>
                  <Link href={`/jobs/${job.id}`} className="block rounded-lg border border-line bg-white p-3.5 hover:border-accent">
                    <span className="block text-sm leading-5 font-medium">{job.title}</span>
                    <span className="mt-1 block truncate text-xs text-muted">{job.company}{job.location && `, ${job.location}`}</span>
                    {job.applied_on && <span className="mt-2 block text-xs text-muted">Applied {day(job.applied_on)}</span>}
                  </Link>
                </li>
              ))}
            </ul>
          </section>
        );
      })}
    </div>
  );
}

function List({ jobs }: { jobs: Job[] }) {
  return (
    <ul className="panel divide-y divide-line overflow-hidden">
      {jobs.map((job) => (
        <li key={job.id}>
          <Link href={`/jobs/${job.id}`} className="flex items-center justify-between gap-4 px-5 py-4 hover:bg-canvas">
            <span className="min-w-0">
              <span className="block truncate text-sm font-medium">{job.title}</span>
              <span className="block truncate text-xs text-muted">{job.company}{job.location && `, ${job.location}`}</span>
            </span>
            <span className="flex shrink-0 items-center gap-4">
              <span className="hidden text-xs text-muted sm:inline">{job.applied_on ? `Applied ${day(job.applied_on)}` : <>Saved <When at={job.created_at} /></>}</span>
              <StatusBadge status={job.status} />
            </span>
          </Link>
        </li>
      ))}
    </ul>
  );
}

export function JobBrowser({ jobs }: { jobs: Job[] }) {
  const [search, setSearch] = useState("");
  const [view, setView] = useState<"board" | "list">("board");
  const words = search.toLowerCase().split(/\s+/).filter(Boolean);
  const found = jobs.filter((job) => words.every((word) => `${job.title} ${job.company} ${job.location}`.toLowerCase().includes(word)));
  return (
    <>
      <div className="mb-5 flex flex-wrap gap-3">
        <input type="search" className="field max-w-xs" placeholder="Search jobs" aria-label="Search jobs" value={search} onChange={(e) => setSearch(e.target.value)} />
        <div role="group" aria-label="View" className="flex rounded-lg border border-line bg-white p-0.5">
          {(["board", "list"] as const).map((name) => (
            <button key={name} type="button" aria-pressed={view === name} onClick={() => setView(name)}
              className={`min-h-9 rounded-md px-3 text-sm capitalize ${view === name ? "bg-accent-soft font-medium text-accent" : "text-muted"}`}>{name}</button>
          ))}
        </div>
      </div>
      <p role="status" className={found.length ? "sr-only" : "py-10 text-center text-sm text-muted"}>
        {found.length ? `${found.length} jobs` : "No jobs match that search."}
      </p>
      {found.length > 0 && (view === "board" ? <Board jobs={found} /> : <List jobs={found} />)}
    </>
  );
}
