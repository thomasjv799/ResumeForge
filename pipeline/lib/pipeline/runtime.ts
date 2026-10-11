import { env } from "cloudflare:workers";
import { getChatGPTUser } from "../../app/chatgpt-auth";
import { handleApi } from "./api";
export async function route(request: Request) {
  const user = await getChatGPTUser();
  return handleApi(request, user?.userId ?? null, env.DB);
}
