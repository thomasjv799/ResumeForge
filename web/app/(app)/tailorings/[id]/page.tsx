import type { Metadata } from "next";
import { Review } from "@/components/review";
import { load } from "@/lib/api";
import type { Me, Message, ResumeDetail, Tailoring } from "@/lib/types";

export const metadata: Metadata = { title: "Review edits" };

export default async function TailoringPage({ params }: { params: Promise<{ id: string }> }) {
  const id = encodeURIComponent((await params).id);
  const [tailoring, me, messages] = await Promise.all([
    load<Tailoring>(`/tailorings/${id}`), load<Me>("/me"), load<Message[]>(`/tailorings/${id}/messages`),
  ]);
  const { pieces } = await load<ResumeDetail>(`/resumes/${tailoring.resume.id}`);
  const sections = Object.fromEntries(pieces.map((piece) => [piece.id, piece.section]));
  return <Review key={tailoring.id} initial={tailoring} me={me} sections={sections} messages={messages} />;
}
