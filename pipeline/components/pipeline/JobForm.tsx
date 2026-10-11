"use client";
import { useRef, useState } from "react";
import { ArrowRight, X } from "lucide-react";
import type { Job } from "../../lib/pipeline/contracts";
import { api, messageFor, mutationId } from "../../lib/pipeline/client";
export function JobForm({
  onSaved,
  onCancel,
}: {
  onSaved: (job: Job) => void;
  onCancel: () => void;
}) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const request = useRef({ payload: "", key: "" });
  return (
    <form
      className="panel mb-6 p-6"
      aria-label="Add a job"
      onSubmit={async (e) => {
        e.preventDefault();
        if (busy) return;
        const form = new FormData(e.currentTarget);
        const job = Object.fromEntries(
          ["title", "company", "location", "applyUrl", "description"].map(
            (key) => [key, String(form.get(key) ?? "")],
          ),
        );
        setBusy(true);
        setError("");
        try {
          onSaved(
            await api<Job>("/api/jobs", {
              method: "POST",
              body: JSON.stringify({
                job,
                requestId: mutationId(request, job),
              }),
            }),
          );
        } catch (error) {
          setError(messageFor(error));
        } finally {
          setBusy(false);
        }
      }}
    >
      <div className="mb-5 flex justify-between">
        <div>
          <h2 className="text-lg font-semibold">
            One opportunity to start with.
          </h2>
          <p className="mt-1 text-xs text-muted">
            Save a job you found. You can prepare its resume next.
          </p>
        </div>
        <button
          type="button"
          className="btn !px-3"
          onClick={onCancel}
          disabled={busy}
          aria-label="Close job form"
        >
          <X size={17} />
        </button>
      </div>
      <fieldset disabled={busy} className="grid gap-4 sm:grid-cols-2">
        {[
          ["title", "Job title", true, "text", 200],
          ["company", "Company", true, "text", 200],
          ["location", "Location", false, "text", 200],
          ["applyUrl", "Application link", true, "url", 2048],
        ].map(([name, label, required, type, max]) => (
          <label key={String(name)} className="field-label">
            {String(label)}
            <input
              autoFocus={name === "title"}
              className="field mt-2"
              name={String(name)}
              required={Boolean(required)}
              type={String(type)}
              maxLength={Number(max)}
              placeholder={
                name === "applyUrl"
                  ? "https://company.com/careers/…"
                  : undefined
              }
            />
          </label>
        ))}
        <label className="field-label sm:col-span-2">
          Job description{" "}
          <span className="font-normal text-muted">(optional)</span>
          <textarea
            className="field mt-2 min-h-28"
            name="description"
            maxLength={50000}
          />
        </label>
      </fieldset>
      {error && (
        <p className="mt-4 text-sm text-red-700" role="alert">
          {error}
        </p>
      )}
      <div className="mt-5 flex justify-end">
        <button className="btn-primary" disabled={busy}>
          {busy ? "Saving…" : "Save job"}
          <ArrowRight size={15} />
        </button>
      </div>
    </form>
  );
}
