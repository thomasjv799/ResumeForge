import { requireChatGPTUser } from "../../chatgpt-auth";
import { JobDetail } from "../../../components/pipeline/JobDetail";
export const dynamic = "force-dynamic";
export default async function Page({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  await requireChatGPTUser(`/jobs/${encodeURIComponent(id)}`);
  return <JobDetail key={id} jobId={id} />;
}
