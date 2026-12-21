import type { Metadata } from "next";
import Link from "next/link";
import { TailoringList } from "@/components/tailoring-list";
import { Empty, PageHeader } from "@/components/ui";
import { load } from "@/lib/api";
import type { TailoringSummary } from "@/lib/types";

export const metadata: Metadata = { title: "Tailorings" };

export default async function Tailorings() {
  const items = await load<TailoringSummary[]>("/tailorings");
  const start = <Link href="/tailorings/new" className="btn btn-primary">Tailor a resume</Link>;
  return (
    <>
      <PageHeader title="Tailorings" action={items.length > 0 && start} />
      {items.length ? <div className="panel overflow-hidden"><TailoringList items={items} /></div>
        : <Empty title="Nothing tailored yet" action={start}>Pick a resume and a saved job, then decide each suggested edit.</Empty>}
    </>
  );
}
