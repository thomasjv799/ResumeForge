/** Calls from the browser. They go to this site, which adds the token and passes them on. */

export class CallError extends Error {
  constructor(message: string, readonly status: number, readonly line?: number) {
    super(message);
  }
}

const OFFLINE = "We couldn't reach the server. Check your connection and try again.";

async function request(method: string, path: string, body?: unknown): Promise<Response> {
  const form = body instanceof FormData;
  let response: Response;
  try {
    response = await fetch(`/api/backend${path}`, {
      method,
      headers: body && !form ? { "Content-Type": "application/json" } : undefined,
      body: form ? body : body === undefined ? undefined : JSON.stringify(body),
    });
  } catch {
    throw new CallError(OFFLINE, 0);
  }
  if (response.ok) return response;
  const { detail, line } = await response.json().catch(() => ({}));
  if (response.status === 401) {
    window.location.assign(`/login?next=${encodeURIComponent(window.location.pathname)}`);
  }
  throw new CallError(typeof detail === "string" ? detail : "Something went wrong. Please try again.", response.status, line ?? undefined);
}

export async function call<T = void>(method: string, path: string, body?: unknown): Promise<T> {
  const response = await request(method, path, body);
  return response.status === 204 ? (undefined as T) : response.json();
}

export async function getFile(path: string): Promise<{ blob: Blob; name: string }> {
  const response = await request("GET", path);
  const name = /filename="([^"]+)"/.exec(response.headers.get("content-disposition") ?? "")?.[1] ?? "download";
  return { blob: await response.blob(), name };
}

export async function download(path: string) {
  const { blob, name } = await getFile(path);
  const url = URL.createObjectURL(blob);
  const link = Object.assign(document.createElement("a"), { href: url, download: name });
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 10_000);
}

export function explain(error: unknown): string {
  if (error instanceof CallError) return error.line ? `${error.message} (line ${error.line})` : error.message;
  return "Something went wrong. Please try again.";
}
