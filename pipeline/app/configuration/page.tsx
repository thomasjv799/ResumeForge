import { requireChatGPTUser } from "../chatgpt-auth";
import { Upcoming } from "../../components/pipeline/Upcoming";
export const dynamic = "force-dynamic";
export default async function Page() {
  await requireChatGPTUser("/configuration");
  return <Upcoming page="configuration" />;
}
