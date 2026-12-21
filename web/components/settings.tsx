"use client";
import { useState } from "react";
import { signOut } from "@/app/actions";
import { call, download } from "@/lib/client";
import type { Me } from "@/lib/types";
import { ConfirmButton, Problem, useAction } from "./ui";

function Code({ children }: { children: string }) {
  const [copied, setCopied] = useState(false);
  return (
    <div className="mt-2 flex items-start gap-2 rounded-lg bg-ink p-3">
      <code className="min-w-0 grow text-xs leading-5 break-all text-white">{children}</code>
      <button type="button" className="btn btn-small" onClick={async () => { await navigator.clipboard.writeText(children); setCopied(true); }}>
        <span role="status">{copied ? "Copied" : "Copy"}</span>
      </button>
    </div>
  );
}

function Connector({ me }: { me: Me }) {
  const [token, setToken] = useState("");
  const { busy, problem, run } = useAction();
  const command = `claude mcp add --transport http resume-forge ${me.connector_url}`;
  return (
    <section className="panel p-5">
      <h2>Connect Claude or another AI app</h2>
      <p className="mt-2 text-sm text-muted">A connected app can list your resumes and jobs, suggest edits and update applications. It uses its own AI, so it works even when this site has none. It can&apos;t accept an edit that adds a claim.</p>
      {me.local_mode ? (
        <>
          <p className="mt-4 text-sm">For the local trial, make a token, then run the command it gives you.</p>
          <div className="mt-3 space-y-3">
            {!token && <button type="button" className="btn" disabled={!!busy} onClick={() => run("token", async () => setToken((await call<{ token: string }>("POST", "/me/connector-token")).token))}>Make a token</button>}
            <Problem>{problem}</Problem>
            {token && <><Code>{`${command} --header "Authorization: Bearer ${token}"`}</Code><p className="text-xs text-muted">It works for 30 days. Anyone who has it can read and change this trial account.</p></>}
          </div>
        </>
      ) : (
        <><p className="mt-4 text-sm">Add this address as a connector. The app will ask you to sign in.</p><Code>{me.connector_url}</Code><p className="mt-4 text-sm">In Claude Code:</p><Code>{command}</Code></>
      )}
    </section>
  );
}

export function Settings({ me }: { me: Me }) {
  const { busy, problem, run } = useAction();
  return (
    <div className="space-y-6">
      <section className="panel p-5">
        <h2>Account</h2>
        <dl className="mt-3 grid gap-x-8 gap-y-3 text-sm sm:grid-cols-[auto_1fr]">
          <dt className="text-muted">Signed in as</dt><dd className="break-words">{me.display_name && `${me.display_name}, `}{me.email}</dd>
          <dt className="text-muted">Tailorings today</dt><dd>{me.tailorings_used} of {me.tailorings_limit}</dd>
          <dt className="text-muted">Assistant messages today</dt><dd>{me.messages_used} of {me.messages_limit}</dd>
          <dt className="text-muted">Resets</dt><dd suppressHydrationWarning>{new Date(me.resets_at).toLocaleString([], { weekday: "long", hour: "numeric", minute: "2-digit" })}</dd>
          <dt className="text-muted">AI</dt><dd>{me.ai_connected ? me.ai_model : "Not connected"}</dd>
        </dl>
      </section>
      <Connector me={me} />
      <section className="panel p-5">
        <h2>Your data</h2>
        <p className="mt-2 text-sm text-muted">Download everything saved in your account, or delete it.</p>
        <div className="mt-4 flex flex-wrap gap-2">
          <button type="button" className="btn" disabled={!!busy} onClick={() => run("data", () => download("/me/data"))}>Download my data</button>
          <ConfirmButton label="Delete everything" title="Delete everything?" confirm="Delete it all"
            onConfirm={async () => { await call("DELETE", "/me"); await signOut(); }}>
            Every resume, job, tailoring and message is deleted. This can&apos;t be undone.
          </ConfirmButton>
        </div>
        <div className="mt-3"><Problem>{problem}</Problem></div>
      </section>
    </div>
  );
}
