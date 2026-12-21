import type { Metadata } from "next";
import { ResumeDetail } from "@/components/resume-detail";
import { load } from "@/lib/api";
import type { ResumeDetail as Detail, Template } from "@/lib/types";

export const metadata: Metadata = { title: "Resume" };

export default async function ResumePage({ params }: { params: Promise<{ id: string }> }) {
  const [detail, templates] = await Promise.all([
    load<Detail>(`/resumes/${encodeURIComponent((await params).id)}`), load<Template[]>("/templates"),
  ]);
  return <ResumeDetail detail={detail} templates={templates} />;
}
