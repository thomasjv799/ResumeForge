import Link from "next/link";
import type { TailoringSummary } from "@/lib/types";
import { When } from "./when";

const LABEL = { running: "Working", ready: "Ready to review", saved: "Saved", failed: "Didn't finish" };
const LOOK = { running: "bg-info-soft text-info", ready: "bg-info-soft text-info", saved: "bg-good-soft text-good", failed: "bg-bad-soft text-bad" };

export function TailoringList({ items }: { items: TailoringSummary[] }) {
  return (
    <ul className="divide-y divide-line">
      {items.map((item) => {
        const state = item.saved ? "saved" : item.status;
        return <li key={item.id}>
          <Link href={`/tailorings/${item.id}`} className="flex items-center justify-between gap-4 px-5 py-3.5 hover:bg-canvas">
            <span className="min-w-0">
              <span className="block truncate text-sm font-medium">{item.job_title}, {item.company}</span>
              <span className="block truncate text-xs text-muted">{item.resume_name}, <When at={item.created_at} /></span>
            </span>
            <span className={`badge ${LOOK[state]}`}>{LABEL[state]}</span>
          </Link>
        </li>;
      })}
    </ul>
  );
}
