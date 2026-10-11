import { requireChatGPTUser } from "../../../chatgpt-auth";
import { ResumeWorkspace } from "../../../../components/resume/ResumeWorkspace";
export const dynamic = "force-dynamic";
export default async function Page({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  await requireChatGPTUser(`/jobs/${encodeURIComponent(id)}/resume`);
  return <ResumeWorkspace key={id} jobId={id} />;
}
