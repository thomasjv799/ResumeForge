"use client";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { call, download } from "@/lib/client";
import type { ResumeDetail as Detail, Template, Version } from "@/lib/types";
import { ImportCheck } from "./import-check";
import { PdfPreview } from "./pdf-preview";
import { When } from "./when";
import { ConfirmButton, PageHeader, Problem, useAction } from "./ui";

export function ResumeDetail({ detail, templates }: { detail: Detail; templates: Template[] }) {
  const router = useRouter();
  const { resume } = detail;
  const [chosen, setChosen] = useState<string | null>(null);
  const { busy, problem, run } = useAction();
  const version = detail.versions.find((v) => v.id === chosen) ?? detail.versions[0];
  const ownLayout = resume.source_format === "tex";
  const kinds = ownLayout ? ["pdf", "tex"] : ["pdf", "docx", "tex"];
  const names: Record<string, string> = { pdf: "PDF", docx: "Word", tex: ".tex" };

  const remove = (
    <ConfirmButton label="Delete" title="Delete this resume?" confirm="Delete resume"
      onConfirm={async () => { await call("DELETE", `/resumes/${resume.id}`); router.push("/resumes"); router.refresh(); }}>
      Every version and tailoring made from it is deleted too. This can&apos;t be undone.
    </ConfirmButton>
  );
  if (!resume.confirmed) {
    return (
      <>
        <PageHeader title={`Check ${resume.name}`} action={remove}>Compare the fields with the text from your file and fix anything in the wrong place.</PageHeader>
        <ImportCheck detail={detail} onDone={() => router.refresh()} />
      </>
    );
  }
  return (
    <>
      <PageHeader title={resume.name} action={<>
        {remove}
        <button type="button" className="btn" onClick={() => run("original", () => download(`/resumes/${resume.id}/original`))}>Original file</button>
        <Link className="btn btn-primary" href={`/tailorings/new?resume=${resume.id}`}>Tailor this resume</Link>
      </>} />
      <div className="mb-4"><Problem>{problem}</Problem></div>
      <div className="grid items-start gap-6 lg:grid-cols-[320px_minmax(0,1fr)]">
        <div className="space-y-6">
          <section className="panel p-5">
            <h2>Download version {version.number}</h2>
            <div className="mt-3 flex flex-wrap gap-2">
              {kinds.map((kind) => (
                <button key={kind} type="button" className="btn" disabled={!!busy} onClick={() => run(kind, () => download(`/versions/${version.id}/export.${kind}`))}>{names[kind]}</button>
              ))}
            </div>
            {ownLayout && <p className="mt-3 text-xs text-muted">LaTeX resumes keep their own layout. To get a Word file, download the PDF, add it as a new resume and pick a template.</p>}
          </section>
          {!ownLayout && (
            <fieldset className="panel p-5" disabled={!!busy}>
              <legend className="float-left mb-3 text-base font-semibold">Template</legend>
              <div className="clear-both space-y-2">
                {templates.map((template) => (
                  <label key={template.id} className={`flex cursor-pointer gap-3 rounded-lg border p-3 ${version.template === template.id ? "border-accent bg-accent-soft" : "border-line"}`}>
                    <input type="radio" name="template" className="mt-1" checked={version.template === template.id}
                      onChange={() => run("template", async () => {
                        const made = await call<Version>("POST", `/versions/${version.id}/template`, { template: template.id });
                        setChosen(made.id);
                        router.refresh();
                      })} />
                    <span><span className="block text-sm font-medium">{template.name}</span><span className="text-xs text-muted">{template.description}</span></span>
                  </label>
                ))}
              </div>
              <p className="mt-3 text-xs text-muted">Changing it saves a new version.</p>
            </fieldset>
          )}
          <section className="panel overflow-hidden">
            <h2 className="border-b border-line px-5 py-3.5">Versions</h2>
            <ul className="divide-y divide-line">
              {detail.versions.map((v) => (
                <li key={v.id}>
                  <button type="button" aria-pressed={v.id === version.id} onClick={() => setChosen(v.id)}
                    className={`flex w-full justify-between px-5 py-3 text-left text-sm ${v.id === version.id ? "bg-accent-soft font-medium text-accent" : "hover:bg-canvas"}`}>
                    <span>Version {v.number}{v.job_id && ", tailored"}</span><span className="text-xs"><When at={v.created_at} /></span>
                  </button>
                </li>
              ))}
            </ul>
          </section>
        </div>
        <PdfPreview path={`/versions/${version.id}/export.pdf?inline=true`} className="h-[82dvh] max-md:h-40" />
      </div>
    </>
  );
}
