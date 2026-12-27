"use client";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useState } from "react";
import { call, download } from "@/lib/client";
import type { Edit, Me, Message, Tailoring, Version } from "@/lib/types";
import { Assistant } from "./assistant";
import { EditCard, type EditActions } from "./edit-card";
import { PdfPreview } from "./pdf-preview";
import { ScorePanel } from "./score-panel";
import { PageHeader, Problem, useAction } from "./ui";

const STEPS = { reading: "Reading what the job asks for", writing: "Finding lines to reword", checking: "Checking that nothing new was claimed", done: "Finishing" };
const TABS = { edits: "Edits", match: "Match", preview: "Preview", assistant: "Assistant" };
type Tab = keyof typeof TABS;

export function Review({ initial, me, sections, messages }: {
  initial: Tailoring; me: Me; sections: Record<string, string>; messages: Message[];
}) {
  const router = useRouter();
  const [tailoring, setTailoring] = useState(initial);
  const [tab, setTab] = useState<Tab>("edits");
  const { busy, problem, run } = useAction();
  const path = `/tailorings/${tailoring.id}`;
  const running = tailoring.status === "running";
  const reload = useCallback(async () => setTailoring(await call<Tailoring>("GET", path)), [path]);

  useEffect(() => {
    if (!running) return;
    const timer = setInterval(() => void reload().catch(() => undefined), 1500);
    return () => clearInterval(timer);
  }, [running, reload]);

  const editPath = (edit: Edit) => `${path}/edits/${edit.id}`;
  const actions: EditActions = {
    decide: async (edit, decision) => setTailoring(await call("POST", `${editPath(edit)}/decision`, { decision })),
    confirm: async (edit) => setTailoring(await call("POST", `${editPath(edit)}/confirm`)),
    rewrite: async (edit, new_text) => setTailoring(await call("PUT", editPath(edit), { new_text })),
  };
  const finish = () => run("finish", async () => {
    const version = await call<Version>("POST", `${path}/finish`);
    setTailoring({ ...tailoring, result_version_id: version.id });
    router.refresh();
  });

  const title = `${tailoring.job.title}, ${tailoring.job.company}`;
  if (tailoring.status !== "ready") {
    return (
      <div className="mx-auto max-w-2xl">
        <PageHeader title={title}>{tailoring.resume.name}</PageHeader>
        {running ? (
          <div className="panel p-6" role="status">
            <p className="font-medium">{STEPS[tailoring.step]}…</p>
            <p className="mt-2 text-sm text-muted">You can leave this page. The work carries on.</p>
            <div className="mt-5 h-1.5 overflow-hidden rounded-full bg-line"><div className="h-full w-1/3 animate-pulse rounded-full bg-accent" /></div>
          </div>
        ) : (
          <div className="panel space-y-4 p-6">
            <Problem>{tailoring.error ?? "This one didn't finish."}</Problem>
            <p className="text-sm text-muted">It didn&apos;t count towards today&apos;s limit.</p>
            <Link className="btn btn-primary" href={`/tailorings/new?job=${tailoring.job.id}&resume=${tailoring.resume.id}`}>Try again</Link>
          </div>
        )}
      </div>
    );
  }

  const accepted = tailoring.edits.filter((edit) => edit.decision === "accepted");
  const done = tailoring.result_version_id;
  const kinds = tailoring.version.template ? ["pdf", "docx", "tex"] : ["pdf", "tex"];
  const show = (name: Tab, wide = "") => `${tab === name ? "" : "hidden"} ${wide}`;
  return (
    <>
      <PageHeader title={title} action={done ? kinds.map((kind) => (
        <button key={kind} type="button" className="btn btn-primary" disabled={!!busy} onClick={() => run(kind, () => download(`/versions/${done}/export.${kind}`))}>
          Download {kind === "pdf" ? "PDF" : kind === "docx" ? "Word" : ".tex"}
        </button>
      )) : (
        <button type="button" className="btn btn-primary" disabled={!!busy || !accepted.length} onClick={finish}>
          {accepted.length ? `Save with ${accepted.length} ${accepted.length === 1 ? "edit" : "edits"}` : "Accept an edit to save"}
        </button>
      )}>
        {tailoring.resume.name}, version {tailoring.version.number}
      </PageHeader>
      <div className="mb-4 space-y-3 empty:hidden">
        {problem && <Problem>{problem}</Problem>}
        {done && (
          <p role="status" className="rounded-lg bg-good-soft px-4 py-3 text-sm text-good">
            Saved as a new version. <Link className="font-medium underline" href={`/resumes/${tailoring.resume.id}`}>See all versions</Link> or <Link className="font-medium underline" href={`/jobs/${tailoring.job.id}`}>update the application</Link>.
          </p>
        )}
      </div>
      <nav aria-label="Parts of this tailoring" className="mb-4 flex gap-1 overflow-x-auto rounded-lg border border-line bg-white p-1 xl:hidden">
        {(Object.keys(TABS) as Tab[]).map((name) => (
          <button key={name} type="button" aria-pressed={tab === name} onClick={() => setTab(name)}
            className={`min-h-10 grow rounded-md px-3 text-sm ${tab === name ? "bg-accent-soft font-medium text-accent" : "text-muted"}`}>
            {TABS[name]}
          </button>
        ))}
      </nav>
      <div className="grid items-start gap-5 xl:grid-cols-[280px_minmax(0,1fr)_minmax(0,1fr)]">
        <div className={show("match", "xl:block")}><ScorePanel tailoring={tailoring} /></div>
        <section className={show("edits", "xl:block")} aria-label="Suggested edits">
          {tailoring.edits.length ? (
            <div className="space-y-3">
              {tailoring.edits.map((edit) => <EditCard key={edit.id} edit={edit} section={sections[edit.piece_id]} locked={!!done} actions={actions} />)}
            </div>
          ) : (
            <div className="panel p-6 text-sm text-muted">
              <h2 className="text-ink">No edits to suggest</h2>
              <p className="mt-2">Your resume already uses the posting&apos;s words, or it doesn&apos;t mention what the posting asks for. The Match list shows which.</p>
            </div>
          )}
        </section>
        <div className={tab === "preview" || tab === "assistant" ? "" : "hidden xl:block"}>
          <div role="group" aria-label="Side panel" className="mb-3 flex gap-1 max-xl:hidden">
            {(["preview", "assistant"] as const).map((name) => {
              const on = (tab === "assistant") === (name === "assistant");
              return <button key={name} type="button" aria-pressed={on} onClick={() => setTab(name)} className={`btn btn-small ${on ? "border-accent text-accent" : ""}`}>{TABS[name]}</button>;
            })}
          </div>
          {tab === "assistant"
            ? <Assistant tailoringId={tailoring.id} me={me} initial={messages} locked={!!done} onReply={reload} />
            : <PdfPreview path={`${path}/preview.pdf`} stamp={accepted.map((edit) => edit.id + edit.new_text).join()} className="h-[78dvh] max-md:h-40" />}
        </div>
      </div>
    </>
  );
}
