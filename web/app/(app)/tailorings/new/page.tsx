import type { Metadata } from "next";
import { NewTailoring } from "@/components/new-tailoring";
import { PageHeader } from "@/components/ui";
import { load } from "@/lib/api";
import type { Job, Me, Resume } from "@/lib/types";

export const metadata: Metadata = { title: "Tailor a resume" };

export default async function New({ searchParams }: { searchParams: Promise<{ job?: string; resume?: string }> }) {
  const [me, jobs, resumes, query] = await Promise.all([load<Me>("/me"), load<Job[]>("/jobs"), load<Resume[]>("/resumes"), searchParams]);
  return (
    <div className="mx-auto max-w-2xl">
      <PageHeader title="Tailor a resume">You&apos;ll decide every suggested edit before anything changes.</PageHeader>
      <NewTailoring me={me} jobs={jobs} resumes={resumes} job={query.job} resume={query.resume} />
    </div>
  );
}
