import type { Metadata } from "next";
import { JobForm } from "@/components/job-form";
import { PageHeader } from "@/components/ui";

export const metadata: Metadata = { title: "Add a job" };

export default function NewJob() {
  return <div className="mx-auto max-w-3xl"><PageHeader title="Add a job" /><JobForm /></div>;
}
