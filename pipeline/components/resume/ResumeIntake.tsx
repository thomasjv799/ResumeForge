"use client";
import { useEffect, useRef, useState } from "react";
import { motion, MotionConfig, useReducedMotion } from "motion/react";
import {
  ArrowRight,
  Check,
  FileText,
  ShieldCheck,
  UploadCloud,
} from "lucide-react";
import { assessResume, extractResume, validateFile } from "./extract";
import { downloadText } from "./download";
import { api, messageFor, mutationId } from "../../lib/pipeline/client";
import type { Job, ResumeVersion } from "../../lib/pipeline/contracts";
type Props = { job?: Job; onSaved: (version: ResumeVersion) => void };
export function ResumeIntake(props: Props) {
  return <IntakeSession key={props.job?.id ?? "standalone"} {...props} />;
}
function IntakeSession({ job, onSaved }: Props) {
  const [view, setView] = useState<"upload" | "processing" | "results">(
    "upload",
  );
  const [stage, setStage] = useState(0);
  const [source, setSource] = useState("");
  const [draft, setDraft] = useState("");
  const [fileName, setFileName] = useState("");
  const [editing, setEditing] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [saving, setSaving] = useState(false);
  const [savedText, setSavedText] = useState<string | null>(null);
  const sequence = useRef(0);
  const input = useRef<HTMLInputElement>(null);
  const heading = useRef<HTMLHeadingElement>(null);
  const request = useRef({ payload: "", key: "" });
  const reduced = useReducedMotion();
  useEffect(
    () => () => {
      sequence.current++;
    },
    [],
  );
  useEffect(() => {
    heading.current?.focus();
  }, [view]);
  function restart() {
    sequence.current++;
    setView("upload");
    setSource("");
    setDraft("");
    setEditing(false);
    setError("");
    setNotice("");
    setSavedText(null);
  }
  async function upload(file?: File) {
    if (!file) return;
    const id = ++sequence.current;
    setError("");
    try {
      validateFile(file);
      setView("processing");
      setStage(0);
      const bytes = new Uint8Array(await file.arrayBuffer());
      const pause = () =>
        new Promise((resolve) => setTimeout(resolve, reduced ? 0 : 350));
      await pause();
      if (id !== sequence.current) return;
      setStage(1);
      await pause();
      const text = extractResume(bytes, file.name);
      if (id !== sequence.current) return;
      setStage(2);
      await pause();
      if (id !== sequence.current) return;
      setSource(text);
      setDraft(text);
      setFileName(file.name);
      setEditing(false);
      setView("results");
    } catch (error) {
      if (id === sequence.current) {
        setError(messageFor(error));
        setView("upload");
      }
    }
  }
  const assessment = assessResume(source);
  return (
    <MotionConfig reducedMotion="user">
      <motion.section
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        transition={{ duration: reduced ? 0 : 0.2 }}
      >
        {view === "upload" && (
          <div className="grid gap-6 xl:grid-cols-[1.3fr_.7fr]">
            <div className="panel p-7 sm:p-10">
              <p className="eyebrow text-accent">
                01 / Start with your experience
              </p>
              <h2
                ref={heading}
                tabIndex={-1}
                className="mt-4 text-3xl leading-tight font-semibold tracking-tight outline-none"
              >
                Your story.
                <br />
                <span className="text-accent">A little more clearly told.</span>
              </h2>
              <p className="mt-4 max-w-lg text-sm leading-7 text-muted">
                Upload your resume, check the extracted text, then choose what
                to edit.
              </p>
              <div
                className="mt-7 rounded-xl border-2 border-dashed border-[#cbc3e1] bg-[#faf9ff] px-5 py-10 text-center"
                onDragOver={(event) => event.preventDefault()}
                onDrop={(event) => {
                  event.preventDefault();
                  void upload(event.dataTransfer.files[0]);
                }}
              >
                <UploadCloud
                  className="mx-auto text-accent"
                  size={35}
                  strokeWidth={1.5}
                />
                <h3 className="mt-4 text-sm font-semibold">
                  Drop your resume here
                </h3>
                <p id="upload-help" className="mt-2 text-xs text-muted">
                  Word (.docx) or plain text · up to 2 MB
                </p>
                <input
                  ref={input}
                  type="file"
                  className="sr-only"
                  accept=".docx,.txt"
                  aria-label="Upload resume"
                  aria-describedby="upload-help"
                  onChange={(event) => {
                    void upload(event.target.files?.[0]);
                    event.target.value = "";
                  }}
                />
                <button
                  className="btn-primary mt-5"
                  onClick={() => input.current?.click()}
                >
                  Choose a resume
                  <ArrowRight size={15} />
                </button>
              </div>
              {error && (
                <p role="alert" className="mt-4 text-sm text-red-700">
                  {error}
                </p>
              )}
            </div>
            <aside className="rounded-xl bg-[#272237] p-7 text-white">
              <ShieldCheck className="text-[#c9b8fa]" size={26} />
              <h3 className="mt-5 text-xl font-medium">
                Your facts. Your decisions.
              </h3>
              <ol className="mt-6 space-y-5 text-sm leading-6 text-[#d4cedf]">
                <li>
                  <strong className="block font-medium text-white">
                    Read first
                  </strong>
                  We extract the document text and check five structural
                  essentials.
                </li>
                <li>
                  <strong className="block font-medium text-white">
                    Edit with permission
                  </strong>
                  A separate copy opens only when you allow editing.
                </li>
                <li>
                  <strong className="block font-medium text-white">
                    Save when ready
                  </strong>
                  {job
                    ? "Save approved text to this job. Your original extracted text stays with that version."
                    : "Choose a saved job to attach a version to your account."}
                </li>
              </ol>
              <p className="mt-7 border-t border-white/15 pt-5 text-xs leading-6 text-[#d4cedf]">
                Parsing stays in your browser. Resume text is stored in your
                account only when you choose Save to this job.
              </p>
            </aside>
          </div>
        )}
        {view === "processing" && (
          <div className="panel mx-auto max-w-xl p-10 text-center">
            <motion.div
              animate={reduced ? {} : { opacity: [0.4, 1, 0.4] }}
              transition={{ repeat: Infinity, duration: 1.5 }}
            >
              <FileText className="mx-auto text-accent" size={40} />
            </motion.div>
            <h2
              ref={heading}
              tabIndex={-1}
              className="mt-6 text-2xl font-semibold outline-none"
            >
              Getting to know your resume.
            </h2>
            <ol className="mt-7 space-y-4 text-left">
              {[
                "Reading your file",
                "Extracting resume text",
                "Checking resume structure",
              ].map((label, index) => (
                <li
                  key={label}
                  className={`flex items-center gap-3 text-sm ${index === stage ? "font-medium text-accent" : "text-muted"}`}
                >
                  <span className="grid size-7 place-items-center rounded-full bg-accent-soft text-accent">
                    {index < stage ? <Check size={14} /> : index + 1}
                  </span>
                  {label}
                </li>
              ))}
            </ol>
            <p role="status" className="sr-only">
              {
                [
                  "Reading your file",
                  "Extracting resume text",
                  "Checking resume structure",
                ][stage]
              }
            </p>
            <button className="btn mt-7" onClick={restart}>
              Cancel
            </button>
          </div>
        )}
        {view === "results" && (
          <>
            <div className="mb-5 flex flex-wrap justify-between gap-4">
              <div>
                <h2
                  ref={heading}
                  tabIndex={-1}
                  className="text-xl font-semibold outline-none"
                >
                  Your resume, understood.
                </h2>
                <p className="mt-2 max-w-md truncate text-xs text-muted">
                  {fileName} · {assessment.words} words
                </p>
              </div>
              <button className="btn" onClick={restart} disabled={saving}>
                Upload another resume
              </button>
            </div>
            <div className="grid items-start gap-5 xl:grid-cols-[.7fr_1.3fr]">
              <div className="space-y-5">
                <section className="rounded-xl bg-[#272237] p-6 text-white">
                  <p className="eyebrow text-[#cec1ef]">Structure score</p>
                  <p className="mt-4 text-5xl font-semibold tracking-tight">
                    {assessment.score}
                    <span className="ml-2 text-base font-normal text-[#d4cedf]">
                      / 100
                    </span>
                  </p>
                  <p className="mt-4 text-xs leading-6 text-[#d4cedf]">
                    {assessment.score / 20} of 5 essentials detected, worth 20
                    points each. This checks email and section words in the
                    original text; it is not an ATS rating or a judgement of
                    your experience.
                  </p>
                </section>
                <section className="panel p-6">
                  <h3 className="font-semibold">What we found</h3>
                  <ul className="mt-5 space-y-4">
                    {assessment.checks.map((check) => (
                      <li key={check.label} className="flex gap-3">
                        <span
                          className={`mt-1 shrink-0 text-xs ${check.passed ? "text-[#246847]" : "text-amber-800"}`}
                        >
                          {check.passed ? <Check size={15} /> : "!"}
                        </span>
                        <div>
                          <p className="text-sm font-medium">{check.label}</p>
                          <p className="mt-1 text-xs leading-5 text-muted">
                            {check.passed
                              ? "Detected in your text."
                              : check.tip}
                          </p>
                        </div>
                      </li>
                    ))}
                  </ul>
                </section>
              </div>
              <div className="min-w-0 space-y-5">
                <section className="rounded-xl border border-[#d7caf5] bg-accent-soft p-6">
                  <div className="flex gap-3">
                    <ShieldCheck className="shrink-0 text-accent" size={22} />
                    <div>
                      <h3 className="font-semibold">
                        {editing
                          ? "Your editable copy is open."
                          : "Would you like to edit your resume?"}
                      </h3>
                      <p className="mt-2 text-sm leading-6 text-muted">
                        {editing
                          ? "Make changes below. Your original stays intact. Save or download only when you’re ready."
                          : "Read the suggestions first. Allow editing to work on a separate copy; no facts are added automatically."}
                      </p>
                    </div>
                  </div>
                  <div className="mt-5 flex flex-wrap gap-2">
                    {editing ? (
                      <>
                        <button
                          className="btn"
                          disabled={saving}
                          onClick={() => {
                            setDraft(source);
                            setEditing(false);
                            setNotice(
                              "Original wording restored in the editor. Saved versions remain unchanged.",
                            );
                          }}
                        >
                          Discard changes
                        </button>
                        <button
                          className="btn"
                          disabled={saving || !draft.trim()}
                          onClick={() =>
                            downloadText(
                              draft,
                              fileName.replace(/\.(docx|txt)$/i, "") +
                                "-edited.txt",
                            )
                          }
                        >
                          Download text copy
                        </button>
                        {job && (
                          <button
                            className="btn-primary"
                            disabled={
                              saving || !draft.trim() || savedText === draft
                            }
                            onClick={async () => {
                              if (saving) return;
                              setSaving(true);
                              setError("");
                              const id = sequence.current;
                              const payload = {
                                fileName,
                                originalText: source,
                                approvedText: draft,
                              };
                              try {
                                const version = await api<ResumeVersion>(
                                  `/api/jobs/${job.id}/resumes`,
                                  {
                                    method: "POST",
                                    body: JSON.stringify({
                                      ...payload,
                                      requestId: mutationId(request, payload),
                                    }),
                                  },
                                );
                                if (id !== sequence.current) return;
                                setSavedText(draft);
                                setNotice("Resume version saved to this job.");
                                onSaved(version);
                              } catch (error) {
                                if (id === sequence.current)
                                  setError(messageFor(error));
                              } finally {
                                if (id === sequence.current) setSaving(false);
                              }
                            }}
                          >
                            {saving
                              ? "Saving…"
                              : savedText === draft
                                ? "Version saved"
                                : "Save to this job"}
                          </button>
                        )}
                      </>
                    ) : (
                      <>
                        <button
                          className="btn-primary"
                          onClick={() => {
                            setEditing(true);
                            setNotice(
                              "Editing enabled. Your original is unchanged.",
                            );
                          }}
                        >
                          Allow editing
                          <ArrowRight size={15} />
                        </button>
                        <button
                          className="btn"
                          onClick={() =>
                            setNotice(
                              "Kept read-only. You can allow editing whenever you’re ready.",
                            )
                          }
                        >
                          Keep read-only
                        </button>
                      </>
                    )}
                  </div>
                  {editing && (
                    <p className="mt-4 text-[11px] leading-5 text-muted">
                      {job
                        ? "Save stores both original and approved text in your account."
                        : "No job selected — this copy stays in your browser."}{" "}
                      Downloads are plain text. Formatted Word export is coming
                      next.
                    </p>
                  )}
                </section>
                <section className="panel overflow-hidden">
                  <div className="flex justify-between border-b border-line p-4">
                    <h3 className="text-sm font-semibold">
                      {editing ? "Edit your copy" : "Extracted resume text"}
                    </h3>
                    <span className="text-xs text-muted">
                      {editing ? "Text only" : "Read-only"}
                    </span>
                  </div>
                  {editing ? (
                    <div className="p-4">
                      <label className="sr-only" htmlFor="resume-copy">
                        Edit resume text
                      </label>
                      <textarea
                        autoFocus
                        id="resume-copy"
                        className="field min-h-[460px] leading-7"
                        value={draft}
                        disabled={saving}
                        maxLength={100000}
                        onChange={(e) => setDraft(e.target.value)}
                      />
                    </div>
                  ) : (
                    <pre className="max-h-[550px] overflow-auto p-6 font-sans text-sm leading-7 whitespace-pre-wrap break-words">
                      {source}
                    </pre>
                  )}
                </section>
                {error && (
                  <p role="alert" className="text-sm text-red-700">
                    {error}
                  </p>
                )}
                <p role="status" className="text-sm text-accent">
                  {notice}
                </p>
              </div>
            </div>
          </>
        )}
      </motion.section>
    </MotionConfig>
  );
}
