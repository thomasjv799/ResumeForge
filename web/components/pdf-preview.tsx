"use client";
import { useEffect, useState } from "react";
import { explain, getFile } from "@/lib/client";
import { Problem } from "./ui";

/** Shows a PDF. Give it a new `stamp` to build it again. */
export function PdfPreview({ path, stamp = "", className = "h-[70dvh]" }: { path: string; stamp?: string; className?: string }) {
  const [state, setState] = useState<{ key: string; url?: string; problem?: string }>({ key: "" });
  const key = `${path}#${stamp}`;
  useEffect(() => {
    let url = "", stale = false;
    const timer = setTimeout(async () => {
      try {
        const { blob } = await getFile(path);
        if (stale) return;
        url = URL.createObjectURL(blob);
        setState({ key, url });
      } catch (error) {
        if (!stale) setState({ key, problem: explain(error) });
      }
    }, 300);
    return () => { stale = true; clearTimeout(timer); if (url) URL.revokeObjectURL(url); };
  }, [path, key]);
  const loading = state.key !== key;
  return (
    <div className={`relative overflow-hidden rounded-xl border border-line bg-white ${className}`} aria-busy={loading}>
      {loading && <p role="status" className="absolute inset-0 grid place-items-center text-sm text-muted">Building the PDF…</p>}
      {!loading && state.problem && <div className="p-4"><Problem>{state.problem}</Problem><p className="mt-3 text-sm text-muted">Other downloads still work.</p></div>}
      {!loading && state.url && (
        <>
          <iframe src={`${state.url}#toolbar=0&view=FitH`} title="Resume preview" className="size-full max-md:hidden" />
          <p className="grid h-full place-items-center md:hidden"><a className="btn btn-primary" href={state.url} target="_blank">Open the PDF</a></p>
        </>
      )}
    </div>
  );
}
