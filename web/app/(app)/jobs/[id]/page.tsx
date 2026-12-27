import type { Metadata } from "next";
import { JobDetail } from "@/components/job-detail";
import { load } from "@/lib/api";
import type { JobDetail as Detail } from "@/lib/types";

export const metadata: Metadata = { title: "Job" };

export default async function JobPage({ params }: { params: Promise<{ id: string }> }) {
  const detail = await load<Detail>(`/jobs/${encodeURIComponent((await params).id)}`);
  return <JobDetail key={detail.job.id} detail={detail} />;
}
