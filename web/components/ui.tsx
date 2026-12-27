"use client";
import { CircleAlert } from "lucide-react";
import { useEffect, useId, useRef, useState } from "react";
import { explain } from "@/lib/client";
import { STATUSES, type Status } from "@/lib/types";

const STATUS_LOOK: Partial<Record<Status, string>> = {
  applied: "bg-info-soft text-info",
  interviewing: "bg-warn-soft text-warn",
  selected: "bg-good-soft text-good",
  rejected: "bg-bad-soft text-bad",
  withdrawn: "bg-canvas text-muted",
};

export function StatusBadge({ status }: { status: Status }) {
  return <span className={`badge ${STATUS_LOOK[status] ?? "bg-accent-soft text-accent"}`}>{STATUSES[status]}</span>;
}

export function Problem({ children }: { children: React.ReactNode }) {
  if (!children) return null;
  return (
    <p role="alert" className="flex items-start gap-2 rounded-lg bg-bad-soft px-3 py-2.5 text-sm text-bad">
      <CircleAlert size={16} className="mt-0.5 shrink-0" aria-hidden />
      <span className="min-w-0 break-words">{children}</span>
    </p>
  );
}

export function Empty({ title, children, action }: { title: string; children: React.ReactNode; action?: React.ReactNode }) {
  return (
    <div className="panel px-6 py-12 text-center">
      <h2>{title}</h2>
      <p className="mx-auto mt-2 max-w-md text-sm text-muted">{children}</p>
      {action && <div className="mt-5">{action}</div>}
    </div>
  );
}

export function PageHeader({ title, children, action }: { title: string; children?: React.ReactNode; action?: React.ReactNode }) {
  return (
    <header className="mb-6 flex flex-wrap items-end justify-between gap-4">
      <div className="min-w-0">
        <h1 className="break-words">{title}</h1>
        {children && <div className="mt-1.5 text-sm text-muted">{children}</div>}
      </div>
      {action && <div className="flex flex-wrap gap-2">{action}</div>}
    </header>
  );
}

/** Runs one action at a time and keeps its error, so every button behaves the same way. */
export function useAction() {
  const [busy, setBusy] = useState<string | null>(null);
  const [problem, setProblem] = useState("");
  async function run(name: string, action: () => Promise<unknown>) {
    if (busy) return;
    setBusy(name);
    setProblem("");
    try {
      await action();
    } catch (error) {
      setProblem(explain(error));
    } finally {
      setBusy(null);
    }
  }
  return { busy, problem, run };
}

export function Dialog({ title, open, onClose, children }: {
  title: string; open: boolean; onClose: () => void; children: React.ReactNode;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  const heading = useId();
  useEffect(() => {
    if (open && !ref.current?.open) ref.current?.showModal();
    if (!open && ref.current?.open) ref.current.close();
  }, [open]);
  return (
    <dialog ref={ref} aria-labelledby={heading} onClose={onClose} className="panel w-[min(34rem,calc(100%-2rem))] p-6">
      <h2 id={heading}>{title}</h2>
      {open && <div className="mt-3">{children}</div>}
    </dialog>
  );
}

export function ConfirmButton({ label, title, children, confirm, onConfirm, className = "btn" }: {
  label: string; title: string; children: React.ReactNode; confirm: string; onConfirm: () => Promise<unknown>; className?: string;
}) {
  const [open, setOpen] = useState(false);
  const { busy, problem, run } = useAction();
  return (
    <>
      <button type="button" className={className} onClick={() => setOpen(true)}>{label}</button>
      <Dialog title={title} open={open} onClose={() => setOpen(false)}>
        <div className="space-y-4 text-sm text-muted">
          <div>{children}</div>
          <Problem>{problem}</Problem>
          <div className="flex justify-end gap-2">
            <button type="button" className="btn" onClick={() => setOpen(false)}>Cancel</button>
            <button type="button" className="btn btn-danger" disabled={!!busy} onClick={() => run("confirm", onConfirm)}>{confirm}</button>
          </div>
        </div>
      </Dialog>
    </>
  );
}
