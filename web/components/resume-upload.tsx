"use client";
import { Upload } from "lucide-react";
import { useRouter } from "next/navigation";
import { useRef, useState } from "react";
import { call } from "@/lib/client";
import type { Resume } from "@/lib/types";
import { Problem, useAction } from "./ui";

export function ResumeUpload() {
  const router = useRouter();
  const input = useRef<HTMLInputElement>(null);
  const [over, setOver] = useState(false);
  const { busy, problem, run } = useAction();
  const upload = (file?: File) => file && run("upload", async () => {
    const form = new FormData();
    form.append("file", file);
    const resume = await call<Resume>("POST", "/resumes", form);
    router.push(`/resumes/${resume.id}`);
    router.refresh();
  });
  return (
    <div className="space-y-3">
      <div onDragOver={(e) => { e.preventDefault(); setOver(true); }} onDragLeave={() => setOver(false)}
        onDrop={(e) => { e.preventDefault(); setOver(false); void upload(e.dataTransfer.files[0]); }}
        className={`flex flex-wrap items-center justify-between gap-4 rounded-xl border-2 border-dashed p-5 ${over ? "border-accent bg-accent-soft" : "border-line bg-white"}`}>
        <div>
          <p className="text-sm font-medium">Add a resume</p>
          <p className="mt-1 text-sm text-muted">LaTeX (.tex), PDF or Word (.docx), up to 5 MB. LaTeX files keep their own layout.</p>
        </div>
        <button type="button" className="btn btn-primary" disabled={!!busy} onClick={() => input.current?.click()}>
          <Upload size={16} aria-hidden />{busy ? "Reading your resume…" : "Choose a file"}
        </button>
        <input ref={input} type="file" accept=".tex,.pdf,.docx" className="sr-only" tabIndex={-1} aria-label="Resume file"
          onChange={(e) => { const file = e.target.files?.[0]; e.target.value = ""; void upload(file); }} />
      </div>
      <Problem>{problem}</Problem>
    </div>
  );
}
