import { requireChatGPTUser } from "../chatgpt-auth";
import { Dashboard } from "../../components/pipeline/Dashboard";
export const dynamic = "force-dynamic";
export default async function Page() {
  await requireChatGPTUser("/applications");
  return <Dashboard mode="applications" />;
}
