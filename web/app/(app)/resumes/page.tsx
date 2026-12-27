import type { Metadata } from "next";
import Link from "next/link";
import { Facts } from "@/components/facts";
import { ResumeUpload } from "@/components/resume-upload";
import { PageHeader } from "@/components/ui";
import { When } from "@/components/when";
import { load } from "@/lib/api";
import type { Fact, Resume } from "@/lib/types";

export const metadata: Metadata = { title: "Resumes" };
const FORMATS = { tex: "LaTeX", pdf: "PDF", docx: "Word" };

export default async function Resumes() {
  const [resumes, facts] = await Promise.all([load<Resume[]>("/resumes"), load<Fact[]>("/facts")]);
  return (
    <>
      <PageHeader title="Resumes" />
      <ResumeUpload />
      {resumes.length > 0 && (
        <ul className="panel mt-6 divide-y divide-line overflow-hidden">
          {resumes.map((resume) => (
            <li key={resume.id}>
              <Link href={`/resumes/${resume.id}`} className="flex items-center justify-between gap-4 px-5 py-4 hover:bg-canvas">
                <span className="min-w-0">
                  <span className="block truncate text-sm font-medium">{resume.name}</span>
                  <span className="block text-xs text-muted">{FORMATS[resume.source_format]}, added <When at={resume.created_at} /></span>
                </span>
                {!resume.confirmed && <span className="badge bg-warn-soft text-warn">Check the import</span>}
              </Link>
            </li>
          ))}
        </ul>
      )}
      <Facts initial={facts} />
    </>
  );
}
