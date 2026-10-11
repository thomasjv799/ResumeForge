import { beforeEach, expect, it, vi } from "vitest";
const state = vi.hoisted(() => ({ headers: new Headers() }));
vi.mock("next/headers", () => ({ headers: async () => state.headers }));
vi.mock("next/navigation", () => ({
  redirect: (path: string) => {
    throw new Error(path);
  },
}));
import JobPage from "../app/jobs/[id]/page";
import ResumePage from "../app/jobs/[id]/resume/page";
import { chatGPTSignInPath } from "../app/chatgpt-auth";
import { handleApi } from "../lib/pipeline/api";
beforeEach(() => {
  state.headers = new Headers();
});
it("returns to the requested nested page after sign-in and renders it for the owner", async () => {
  for (const [page, path] of [
    [JobPage, "/jobs/job-123"],
    [ResumePage, "/jobs/job-123/resume"],
  ] as const) {
    await expect(
      page({ params: Promise.resolve({ id: "job-123" }) }),
    ).rejects.toThrow(chatGPTSignInPath(path));
  }
  state.headers = new Headers({
    "oai-authenticated-user-id": "a",
    "oai-authenticated-user-email": "a@example.test",
  });
  expect(
    (await JobPage({ params: Promise.resolve({ id: "job-123" }) })).props.jobId,
  ).toBe("job-123");
  expect(
    (await ResumePage({ params: Promise.resolve({ id: "job-123" }) })).props
      .jobId,
  ).toBe("job-123");
  expect(chatGPTSignInPath("https://evil.test")).toBe(
    "/signin-with-chatgpt?return_to=%2F",
  );
});
it("denies anonymous requests before storage access and reports missing storage safely", async () => {
  const request = new Request("https://site.test/api/jobs");
  expect((await handleApi(request, null)).status).toBe(401);
  const response = await handleApi(request, "a");
  expect(response.status).toBe(503);
  expect(await response.json()).toMatchObject({
    error: { code: "storage_unavailable" },
  });
  expect(response.headers.get("cache-control")).toBe("no-store");
});
