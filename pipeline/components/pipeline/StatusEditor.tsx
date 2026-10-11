"use client";
import { useRef, useState } from "react";
import {
  ApiError,
  statuses,
  statusLabels,
  type Application,
  type ApplicationStatus,
  type ResumeVersion,
} from "../../lib/pipeline/contracts";
import { api, messageFor, mutationId } from "../../lib/pipeline/client";
export function StatusEditor({
  jobId,
  application,
  versions,
  onSaved,
  onRefresh,
}: {
  jobId: string;
  application: Application;
  versions: ResumeVersion[];
  onSaved: () => void;
  onRefresh: () => void;
}) {
  const [status, setStatus] = useState<ApplicationStatus>(application.status);
  const [date, setDate] = useState(application.appliedOn ?? "");
  const [notes, setNotes] = useState(application.notes);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [conflict, setConflict] = useState(false);
  const [submitted, setSubmitted] = useState(
    application.submittedResumeVersionId ?? "",
  );
  const request = useRef({ payload: "", key: "" });
  return (
    <form
      className="panel p-6"
      onSubmit={async (e) => {
        e.preventDefault();
        if (busy) return;
        setBusy(true);
        setError("");
        setConflict(false);
        const input = {
          status,
          appliedOn: date || null,
          notes,
          submittedResumeVersionId: submitted || null,
          expectedRevision: application.revision,
        };
        try {
          await api(`/api/jobs/${jobId}/application`, {
            method: "PATCH",
            body: JSON.stringify({
              ...input,
              requestId: mutationId(request, input),
            }),
          });
          onSaved();
        } catch (error) {
          setError(messageFor(error));
          setConflict(error instanceof ApiError && error.status === 409);
        } finally {
          setBusy(false);
        }
      }}
    >
      <h2 className="text-base font-semibold">Keep your progress up to date</h2>
      <p className="mt-2 text-xs leading-6 text-muted">
        Record what happened after you apply on the employer’s website.
      </p>
      <fieldset disabled={busy} className="mt-5 space-y-4">
        <label className="field-label block">
          Application status
          <select
            className="field mt-2"
            value={status}
            onChange={(e) => setStatus(e.target.value as ApplicationStatus)}
          >
            {statuses.map((value) => (
              <option value={value} key={value}>
                {statusLabels[value]}
              </option>
            ))}
          </select>
        </label>
        <label className="field-label block">
          Application date
          <input
            type="date"
            className="field mt-2"
            value={date}
            required={status === "applied"}
            onChange={(e) => setDate(e.target.value)}
          />
        </label>
        <label className="field-label block">
          Submitted resume
          <select
            className="field mt-2"
            value={submitted}
            onChange={(e) => setSubmitted(e.target.value)}
          >
            <option value="">No version selected</option>
            {versions.map((version, index) => (
              <option key={version.id} value={version.id}>
                {version.fileName} · Version {versions.length - index} ·{" "}
                {new Date(version.createdAt).toLocaleString()}
              </option>
            ))}
          </select>
        </label>
        <label className="field-label block">
          Notes
          <textarea
            className="field mt-2 min-h-28"
            placeholder="Contacts, interview details, next steps…"
            value={notes}
            maxLength={10000}
            onChange={(e) => setNotes(e.target.value)}
          />
        </label>
      </fieldset>
      {error && (
        <p role="alert" className="mt-4 text-sm leading-6 text-red-700">
          {error}
        </p>
      )}
      <div className="mt-5 flex flex-wrap gap-2">
        <button className="btn-primary" disabled={busy}>
          {busy ? "Saving…" : "Save progress"}
        </button>
        {conflict && (
          <button type="button" className="btn" onClick={onRefresh}>
            Refresh latest version
          </button>
        )}
      </div>
    </form>
  );
}
