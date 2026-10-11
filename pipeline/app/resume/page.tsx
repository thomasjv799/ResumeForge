import { requireChatGPTUser } from "../chatgpt-auth";
import { ResumeWorkspace } from "../../components/resume/ResumeWorkspace";
export const dynamic = "force-dynamic";
export default async function Page() {
  await requireChatGPTUser("/resume");
  return <ResumeWorkspace />;
}
