// @vitest-environment jsdom
import React from "react";
import "@testing-library/jest-dom/vitest";
import { cleanup, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { openDatabase } from "./database";
import { handleApi } from "../lib/pipeline/api";
import { PipelineService } from "../lib/pipeline/service";
import type { Job } from "../lib/pipeline/contracts";
import { JobDetail } from "../components/pipeline/JobDetail";
import { ResumeIntake } from "../components/resume/ResumeIntake";

const text =
  "Summary\nExperienced engineer building useful tools.\nWork Experience\nCreated services.\nEducation\nUniversity degree.\nSkills\nPython\nalex@example.com";
let database: ReturnType<typeof openDatabase>;
let service: PipelineService;
let job: Job;
beforeEach(async () => {
  database = openDatabase();
  database.migrate();
  service = new PipelineService(database.db);
  job = await service.createJob(
    "a",
    {
      title: "Engineer",
      company: "Acme",
      location: "Remote",
      applyUrl: "https://example.com",
      description: "",
    },
    "job",
  );
  vi.stubGlobal("fetch", (path: string, options?: RequestInit) =>
    handleApi(
      new Request("https://site.test" + path, {
        ...options,
        headers: { ...options?.headers, origin: "https://site.test" },
      }),
      "a",
      database.db,
    ),
  );
  vi.stubGlobal("matchMedia", () => ({
    matches: true,
    addListener() {},
    removeListener() {},
    addEventListener() {},
    removeEventListener() {},
  }));
});
afterEach(() => {
  cleanup();
  database.close();
  vi.unstubAllGlobals();
});
function file() {
  const file = new File([text], "resume.txt");
  Object.defineProperty(file, "arrayBuffer", {
    value: async () => new TextEncoder().encode(text).buffer,
  });
  return file;
}
it("requires editing permission and an explicit save to persist job-linked text", async () => {
  const user = userEvent.setup();
  render(<ResumeIntake job={job} onSaved={() => {}} />);
  await user.upload(screen.getByLabelText("Upload resume"), file());
  await screen.findByRole(
    "button",
    { name: "Allow editing" },
    { timeout: 3000 },
  );
  expect(
    screen.queryByRole("button", { name: "Save to this job" }),
  ).not.toBeInTheDocument();
  expect(await service.listResumeVersions("a", job.id)).toHaveLength(0);
  await user.click(screen.getByRole("button", { name: "Keep read-only" }));
  expect(screen.queryByRole("textbox")).not.toBeInTheDocument();
  await user.click(screen.getByRole("button", { name: "Allow editing" }));
  await user.type(
    screen.getByLabelText("Edit resume text"),
    "\nApproved addition.",
  );
  await user.click(screen.getByRole("button", { name: "Save to this job" }));
  await waitFor(async () =>
    expect(await service.listResumeVersions("a", job.id)).toHaveLength(1),
  );
  expect((await service.listResumeVersions("a", job.id))[0]).toMatchObject({
    jobId: job.id,
    originalText: text,
    approvedText: text + "\nApproved addition.",
  });
  await user.click(screen.getByRole("button", { name: "Discard changes" }));
  await user.click(screen.getByRole("button", { name: "Allow editing" }));
  expect(screen.getByLabelText("Edit resume text")).toHaveValue(text);
});
it("a file completing after switching jobs cannot fill the next job workspace", async () => {
  const user = userEvent.setup();
  const view = render(<ResumeIntake job={job} onSaved={() => {}} />);
  let finish!: (buffer: ArrayBuffer) => void;
  const slow = new File([text], "slow.txt");
  Object.defineProperty(slow, "arrayBuffer", {
    value: () =>
      new Promise<ArrayBuffer>((resolve) => {
        finish = resolve;
      }),
  });
  await user.upload(screen.getByLabelText("Upload resume"), slow);
  view.rerender(
    <ResumeIntake
      job={{ ...job, id: "another-job", title: "Another job" }}
      onSaved={() => {}}
    />,
  );
  finish(new TextEncoder().encode(text).buffer);
  await waitFor(() =>
    expect(
      screen.getByRole("button", { name: "Choose a resume" }),
    ).toBeInTheDocument(),
  );
  expect(
    screen.queryByRole("button", { name: "Allow editing" }),
  ).not.toBeInTheDocument();
  expect(await service.listResumeVersions("a", job.id)).toHaveLength(0);
});

it("remembers the submitted resume version after reloading the job", async () => {
  const version = await service.saveResumeVersion("a", job.id, {
    fileName: "approved.txt",
    originalText: text,
    approvedText: text + " Approved.",
    requestId: "resume",
  });
  const user = userEvent.setup();
  const view = render(<JobDetail jobId={job.id} />);
  await user.selectOptions(
    await screen.findByLabelText("Submitted resume"),
    version.id,
  );
  await user.click(screen.getByRole("button", { name: "Save progress" }));
  await waitFor(async () =>
    expect(
      (await service.getApplication("a", job.id)).submittedResumeVersionId,
    ).toBe(version.id),
  );
  view.unmount();
  render(<JobDetail jobId={job.id} />);
  expect(await screen.findByLabelText("Submitted resume")).toHaveValue(
    version.id,
  );
});
it("cancelling extraction ignores the pending file result", async () => {
  const user = userEvent.setup();
  render(<ResumeIntake job={job} onSaved={() => {}} />);
  let finish!: (value: ArrayBuffer) => void;
  const slow = new File([text], "slow.txt");
  Object.defineProperty(slow, "arrayBuffer", {
    value: () =>
      new Promise<ArrayBuffer>((resolve) => {
        finish = resolve;
      }),
  });
  await user.upload(screen.getByLabelText("Upload resume"), slow);
  await user.click(screen.getByRole("button", { name: "Cancel" }));
  finish(new TextEncoder().encode(text).buffer);
  await waitFor(() =>
    expect(
      screen.getByRole("button", { name: "Choose a resume" }),
    ).toBeInTheDocument(),
  );
  expect(await service.listResumeVersions("a", job.id)).toHaveLength(0);
});
it("a late save response cannot attach its result to a different job", async () => {
  const user = userEvent.setup();
  const onSaved = vi.fn();
  const view = render(<ResumeIntake job={job} onSaved={onSaved} />);
  await user.upload(screen.getByLabelText("Upload resume"), file());
  await user.click(
    await screen.findByRole("button", { name: "Allow editing" }),
  );
  let release!: () => void;
  const pending = new Promise<void>((resolve) => {
    release = resolve;
  });
  vi.stubGlobal("fetch", async (path: string, options?: RequestInit) => {
    const response = await handleApi(
      new Request("https://site.test" + path, {
        ...options,
        headers: { origin: "https://site.test" },
      }),
      "a",
      database.db,
    );
    await pending;
    return response;
  });
  await user.click(screen.getByRole("button", { name: "Save to this job" }));
  await waitFor(async () =>
    expect(await service.listResumeVersions("a", job.id)).toHaveLength(1),
  );
  view.rerender(
    <ResumeIntake job={{ ...job, id: "another-job" }} onSaved={onSaved} />,
  );
  release();
  await waitFor(() =>
    expect(
      screen.getByRole("button", { name: "Choose a resume" }),
    ).toBeInTheDocument(),
  );
  expect(onSaved).not.toHaveBeenCalled();
  expect(
    screen.queryByText("Resume version saved to this job."),
  ).not.toBeInTheDocument();
});
