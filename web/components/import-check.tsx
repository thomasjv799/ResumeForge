"use client";
import { useState } from "react";
import { call } from "@/lib/client";
import type { Resume, ResumeDetail, ResumeFields } from "@/lib/types";
import { Problem, useAction } from "./ui";

type Section = Required<ResumeFields>["sections"][number];
type Entry = Required<Section>["entries"][number];

const lines = (text: string) => text.split("\n").map((line) => line.trim()).filter(Boolean);

function Text({ label, value, onChange, rows }: { label: string; value: string; onChange: (value: string) => void; rows?: number }) {
  return (
    <label className="block min-w-0">
      <span className="mb-1 block text-xs font-medium text-muted">{label}</span>
      {rows ? <textarea className="field" rows={rows} value={value} onChange={(e) => onChange(e.target.value)} />
        : <input className="field" value={value} onChange={(e) => onChange(e.target.value)} />}
    </label>
  );
}

/** Lines are edited as plain text, so typing a new line doesn't fight the cleaned-up list. */
function Lines({ label, value, onChange }: { label: string; value: string[]; onChange: (value: string[]) => void }) {
  const [text, setText] = useState(value.join("\n"));
  return <Text label={label} value={text} rows={Math.min(12, Math.max(2, value.length + 1))} onChange={(next) => { setText(next); onChange(lines(next)); }} />;
}

const withIds = (fields: ResumeFields) => ({
  ...fields,
  sections: (fields.sections ?? []).map((section, s) => ({
    ...section, key: `s${s}`, entries: (section.entries ?? []).map((entry, e) => ({ ...entry, key: `s${s}e${e}` })),
  })),
});

export function ImportCheck({ detail, onDone }: { detail: ResumeDetail; onDone: (resume: Resume) => void }) {
  const check = detail.check!;
  const [fields, setFields] = useState(() => withIds(check.fields));
  const { busy, problem, run } = useAction();
  const setSection = (key: string, part: Partial<Section>) =>
    setFields({ ...fields, sections: fields.sections.map((s) => (s.key === key ? { ...s, ...part } as typeof s : s)) });
  const setEntry = (sectionKey: string, key: string, part: Partial<Entry>) =>
    setSection(sectionKey, { entries: fields.sections.find((s) => s.key === sectionKey)!.entries.map((e) => (e.key === key ? { ...e, ...part } : e)) });
  const save = () => run("save", async () => {
    const clean = { ...fields, sections: fields.sections.map(({ key: _s, ...section }) => ({ ...section, entries: section.entries.map(({ key: _e, ...entry }) => entry) })) };
    onDone(await call<Resume>("POST", `/resumes/${detail.resume.id}/confirm`, clean));
  });
  return (
    <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.3fr)]">
      <section className="panel p-5 lg:sticky lg:top-6 lg:max-h-[calc(100dvh-3rem)] lg:overflow-y-auto" tabIndex={0} aria-labelledby="found">
        <h2 id="found">Text found in your file</h2>
        {check.left_out.length > 0 && (
          <div className="mt-3 rounded-lg bg-warn-soft p-3 text-sm text-warn">
            <p className="font-medium">Not placed in any field yet:</p>
            <ul className="mt-1 list-disc pl-5">{check.left_out.map((line, n) => <li key={n} className="break-words">{line}</li>)}</ul>
          </div>
        )}
        <div className="mt-3 space-y-1.5 text-sm leading-6 break-words text-muted">{check.lines.map((line, n) => <p key={n}>{line}</p>)}</div>
      </section>
      <form className="space-y-4" onSubmit={(event) => { event.preventDefault(); void save(); }}>
        <section className="panel grid gap-4 p-5 sm:grid-cols-2">
          <Text label="Name" value={fields.name ?? ""} onChange={(name) => setFields({ ...fields, name })} />
          <Text label="Headline" value={fields.headline ?? ""} onChange={(headline) => setFields({ ...fields, headline })} />
          <div className="sm:col-span-2"><Lines label="Contact details, one per line" value={fields.contact ?? []} onChange={(contact) => setFields({ ...fields, contact })} /></div>
        </section>
        {fields.sections.map((section) => (
          <section key={section.key} className="panel space-y-4 p-5">
            <div className="flex items-end gap-3">
              <div className="grow"><Text label="Section" value={section.title} onChange={(title) => setSection(section.key, { title })} /></div>
              <button type="button" className="btn" onClick={() => setFields({ ...fields, sections: fields.sections.filter((s) => s.key !== section.key) })}>Remove</button>
            </div>
            {(section.lines?.length || !section.entries.length) ? <Lines label="Lines" value={section.lines ?? []} onChange={(value) => setSection(section.key, { lines: value })} /> : null}
            {section.entries.map((entry) => (
              <div key={entry.key} className="grid gap-3 border-t border-line pt-4 sm:grid-cols-2">
                <Text label="Heading" value={entry.heading ?? ""} onChange={(heading) => setEntry(section.key, entry.key, { heading })} />
                <Text label="Second line" value={entry.subheading ?? ""} onChange={(subheading) => setEntry(section.key, entry.key, { subheading })} />
                <Text label="Dates" value={entry.dates ?? ""} onChange={(dates) => setEntry(section.key, entry.key, { dates })} />
                <Text label="Location" value={entry.location ?? ""} onChange={(location) => setEntry(section.key, entry.key, { location })} />
                <div className="sm:col-span-2"><Lines label="Bullets, one per line" value={entry.bullets ?? []} onChange={(bullets) => setEntry(section.key, entry.key, { bullets })} /></div>
              </div>
            ))}
          </section>
        ))}
        <Problem>{problem}</Problem>
        <div className="flex flex-wrap gap-2">
          <button className="btn btn-primary" disabled={!!busy}>{busy ? "Saving…" : "This is right, save it"}</button>
          <button type="button" className="btn" onClick={() => setFields({ ...fields, sections: [...fields.sections, { key: `new${Date.now()}`, title: "New section", lines: [], entries: [] }] })}>Add a section</button>
        </div>
      </form>
    </div>
  );
}
