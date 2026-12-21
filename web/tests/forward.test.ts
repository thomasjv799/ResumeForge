// @vitest-environment node
import { afterEach, beforeEach, expect, it, vi } from "vitest";

const token = vi.hoisted(() => ({ value: "secret-token" as string | null }));
vi.mock("@/lib/session", () => ({ accessToken: async () => token.value }));
import { GET, POST } from "@/app/api/backend/[...path]/route";

const SITE = "http://localhost:8080";
const send = vi.fn();
const params = (...path: string[]) => ({ params: Promise.resolve({ path }) });
const post = (headers: Record<string, string>, body = "{}") => new Request(`${SITE}/api/backend/jobs`, { method: "POST", headers, body });

beforeEach(() => { token.value = "secret-token"; vi.stubGlobal("fetch", send); send.mockReset().mockImplementation(async () => Response.json({ ok: true })); });
afterEach(() => vi.unstubAllGlobals());

it("adds the token and never passes the browser's cookie on", async () => {
  const request = new Request(`${SITE}/api/backend/versions/1/export.pdf?inline=true`, { headers: { cookie: "rf_session=x", authorization: "Bearer other" } });
  expect((await GET(request, params("versions", "1", "export.pdf"))).status).toBe(200);
  const [url, options] = send.mock.calls[0];
  expect(url).toBe("http://localhost:8000/api/v1/versions/1/export.pdf?inline=true");
  expect(Object.fromEntries(options.headers)).toEqual({ authorization: "Bearer secret-token" });
});

it.each([{}, { origin: "https://bad.example" }, { origin: "null" }] as Record<string, string>[])("refuses a change from another site: %o", async (headers) => {
  expect((await POST(post(headers), params("jobs"))).status).toBe(403);
  expect(send).not.toHaveBeenCalled();
});

it("passes on a change from this site", async () => {
  expect((await POST(post({ origin: SITE }), params("jobs"))).status).toBe(200);
});

it("refuses signed-out calls, paths that climb out, and huge uploads", async () => {
  expect((await POST(post({ origin: SITE, "content-length": "99999999" }), params("resumes"))).status).toBe(413);
  expect((await GET(new Request(SITE), params("..", "..", "openapi.json"))).status).toBe(404);
  token.value = null;
  expect((await GET(new Request(SITE), params("jobs"))).status).toBe(401);
  expect(send).not.toHaveBeenCalled();
});

it("explains a backend that isn't answering", async () => {
  send.mockRejectedValue(new Error("down"));
  expect((await GET(new Request(SITE), params("jobs"))).status).toBe(503);
});
