import { env } from "@/lib/env";
import { accessToken } from "@/lib/session";

const MAX_BODY = 6 * 1024 * 1024; // uploads are 5 MB at most

async function forward(request: Request, { params }: { params: Promise<{ path: string[] }> }): Promise<Response> {
  // Another website must not be able to act with this person's cookie.
  if (request.method !== "GET" && request.headers.get("origin") !== new URL(env.site).origin) {
    return Response.json({ detail: `Open the site at ${env.site} and try again.` }, { status: 403 });
  }
  const { path } = await params;
  if (path.some((part) => part === "." || part === "..")) return Response.json({ detail: "We couldn't find that." }, { status: 404 });
  const token = await accessToken();
  if (!token) return Response.json({ detail: "Please sign in again." }, { status: 401 });
  if (Number(request.headers.get("content-length") ?? 0) > MAX_BODY) {
    return Response.json({ detail: "This file is larger than 5 MB." }, { status: 413 });
  }

  const headers = new Headers({ Authorization: `Bearer ${token}` });
  const type = request.headers.get("content-type");
  if (type) headers.set("Content-Type", type);
  const target = `${env.backend}/api/v1/${path.map(encodeURIComponent).join("/")}${new URL(request.url).search}`;
  let answer: Response;
  try {
    answer = await fetch(target, {
      method: request.method, headers, cache: "no-store", redirect: "manual",
      body: request.method === "GET" ? undefined : await request.arrayBuffer(),
    });
  } catch {
    return Response.json({ detail: "The service is not answering. Please try again in a minute." }, { status: 503 });
  }
  const passed = new Headers({ "Cache-Control": "private, no-store" });
  for (const name of ["content-type", "content-disposition"]) {
    const value = answer.headers.get(name);
    if (value) passed.set(name, value);
  }
  return new Response(answer.status === 204 ? null : answer.body, { status: answer.status, headers: passed });
}

export { forward as DELETE, forward as GET, forward as PATCH, forward as POST, forward as PUT };
