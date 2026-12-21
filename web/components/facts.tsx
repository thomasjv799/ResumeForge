"use client";
import { Trash2 } from "lucide-react";
import { useState } from "react";
import { call } from "@/lib/client";
import type { Fact } from "@/lib/types";
import { Problem, useAction } from "./ui";

export function Facts({ initial }: { initial: Fact[] }) {
  const [facts, setFacts] = useState(initial);
  const { busy, problem, run } = useAction();
  if (!facts.length) return null;
  return (
    <section className="panel mt-6 p-5">
      <h2>Things you&apos;ve confirmed</h2>
      <p className="mt-1 text-sm text-muted">Later tailorings may use these. Remove any that aren&apos;t right.</p>
      <Problem>{problem}</Problem>
      <ul className="mt-3 divide-y divide-line">
        {facts.map((fact) => (
          <li key={fact.id} className="flex items-center justify-between gap-4 py-2.5 text-sm">
            <span className="min-w-0 break-words">{fact.text}</span>
            <button type="button" className="btn btn-small" disabled={!!busy} aria-label={`Remove: ${fact.text}`}
              onClick={() => run(fact.id, async () => { await call("DELETE", `/facts/${fact.id}`); setFacts(facts.filter((f) => f.id !== fact.id)); })}>
              <Trash2 size={15} aria-hidden />
            </button>
          </li>
        ))}
      </ul>
    </section>
  );
}
