import type { Metadata } from "next";
import Link from "next/link";
import { JobBrowser } from "@/components/job-browser";
import { Empty, PageHeader } from "@/components/ui";
import { load } from "@/lib/api";
import type { Job } from "@/lib/types";

export const metadata: Metadata = { title: "Jobs" };

export default async function Jobs() {
  const jobs = await load<Job[]>("/jobs");
  const add = <Link href="/jobs/new" className="btn btn-primary">Add a job</Link>;
  return (
    <>
      <PageHeader title="Jobs" action={jobs.length > 0 && add} />
      {jobs.length ? <JobBrowser jobs={jobs} />
        : <Empty title="No jobs yet" action={add}>Save a posting to tailor your resume to it and keep track of the application.</Empty>}
    </>
  );
}
