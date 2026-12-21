import Link from "next/link";
import { day } from "@/lib/format";
import type { TailoringSummary } from "@/lib/types";

const LABEL = { running: "Working", ready: "Ready to review", failed: "Didn't finish" };
const LOOK = { running: "bg-info-soft text-info", ready: "bg-good-soft text-good", failed: "bg-bad-soft text-bad" };

export function TailoringList({ items }: { items: TailoringSummary[] }) {
  return (
    <ul className="divide-y divide-line">
      {items.map((item) => (
        <li key={item.id}>
          <Link href={`/tailorings/${item.id}`} className="flex items-center justify-between gap-4 px-5 py-3.5 hover:bg-canvas">
            <span className="min-w-0">
              <span className="block truncate text-sm font-medium">{item.job_title}, {item.company}</span>
              <span className="block truncate text-xs text-muted">{item.resume_name}, {day(item.created_at)}</span>
            </span>
            <span className={`badge ${LOOK[item.status]}`}>{LABEL[item.status]}</span>
          </Link>
        </li>
      ))}
    </ul>
  );
}
