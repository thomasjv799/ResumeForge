"use client";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { call } from "@/lib/client";
import type { Job, JobPage } from "@/lib/types";
import { Problem, useAction } from "./ui";

const BLANK = { title: "", company: "", location: "", description: "", apply_url: "" };

export function JobForm({ job, onSaved }: { job?: Job; onSaved?: (job: Job) => void }) {
  const router = useRouter();
  const [values, setValues] = useState(job ? { ...BLANK, ...job, apply_url: job.apply_url ?? "" } : BLANK);
  const [link, setLink] = useState("");
  const { busy, problem, run } = useAction();
  const field = (name: keyof typeof BLANK) => ({
    id: `job-${name}`, name, className: "field", value: values[name],
    onChange: (event: { target: { value: string } }) => setValues({ ...values, [name]: event.target.value }),
  });

  const readLink = () => run("link", async () => {
    const page = await call<JobPage>("POST", "/jobs/read-link", { url: link });
    setValues((old) => ({
      title: page.title || old.title, company: page.company || old.company, location: page.location || old.location,
      description: page.description || old.description, apply_url: page.apply_url || old.apply_url,
    }));
  });

  const save = () => run("save", async () => {
    const { title, company, location, description } = values;
    const body = { title, company, location, description, apply_url: values.apply_url.trim() || null };
    const saved = job
      ? await call<Job>("PUT", `/jobs/${job.id}`, { ...body, revision: job.revision })
      : await call<Job>("POST", "/jobs", body);
    if (onSaved) onSaved(saved);
    else router.push(`/jobs/${saved.id}`);
  });

  return (
    <div className="space-y-5">
      {!job && (
        <form className="panel p-5" onSubmit={(event) => { event.preventDefault(); void readLink(); }}>
          <label className="label" htmlFor="job-link">Link to the posting</label>
          <div className="flex gap-2 max-sm:flex-col">
            <input id="job-link" type="url" className="field" placeholder="https://" value={link} required
              onChange={(event) => setLink(event.target.value)} aria-describedby="job-link-help" />
            <button className="btn" disabled={!!busy}>{busy === "link" ? "Reading…" : "Fill in from link"}</button>
          </div>
          <p id="job-link-help" className="mt-2 text-xs text-muted">
            Works with Greenhouse, Lever and most company pages. For LinkedIn or Workday, paste the text below.
          </p>
        </form>
      )}
      <Problem>{problem}</Problem>
      <form className={job ? "space-y-4" : "panel space-y-4 p-5"} onSubmit={(event) => { event.preventDefault(); void save(); }}>
        <div className="grid gap-4 sm:grid-cols-2">
          <div><label className="label" htmlFor="job-title">Job title</label><input {...field("title")} required maxLength={200} /></div>
          <div><label className="label" htmlFor="job-company">Company</label><input {...field("company")} required maxLength={200} /></div>
          <div><label className="label" htmlFor="job-location">Location</label><input {...field("location")} maxLength={200} /></div>
          <div><label className="label" htmlFor="job-apply_url">Link to apply</label><input {...field("apply_url")} type="url" placeholder="https://" /></div>
        </div>
        <div>
          <label className="label" htmlFor="job-description">Job description</label>
          <textarea {...field("description")} rows={12} aria-describedby="job-description-help" />
          <p id="job-description-help" className="mt-2 text-xs text-muted">Tailoring needs this. Paste the whole posting.</p>
        </div>
        <button className="btn btn-primary" disabled={!!busy}>{busy === "save" ? "Saving…" : job ? "Save changes" : "Save job"}</button>
      </form>
    </div>
  );
}
