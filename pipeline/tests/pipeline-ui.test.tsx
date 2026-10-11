// @vitest-environment jsdom
import React from "react";
import "@testing-library/jest-dom/vitest";
import { cleanup, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { openDatabase } from "./database";
import { handleApi } from "../lib/pipeline/api";
import { PipelineService } from "../lib/pipeline/service";
import { Dashboard } from "../components/pipeline/Dashboard";
import { JobDetail } from "../components/pipeline/JobDetail";

let database: ReturnType<typeof openDatabase>;
let service: PipelineService;
beforeEach(() => {
  database = openDatabase();
  database.migrate();
  service = new PipelineService(database.db);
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
});
afterEach(() => {
  cleanup();
  database.close();
  vi.unstubAllGlobals();
});
it("adds a job and loads the saved record on a fresh dashboard", async () => {
  const user = userEvent.setup();
  const view = render(<Dashboard mode="dashboard" />);
  await user.click(await screen.findByRole("button", { name: "Add job" }));
  await user.type(screen.getByLabelText("Job title"), "Frontend engineer");
  await user.type(screen.getByLabelText("Company"), "Acme");
  await user.type(
    screen.getByLabelText("Application link"),
    "https://example.com/jobs/1",
  );
  await user.click(screen.getByRole("button", { name: "Save job" }));
  expect(
    await screen.findByRole("link", { name: "Frontend engineer" }),
  ).toBeInTheDocument();
  view.unmount();
  render(<Dashboard mode="dashboard" />);
  expect(
    await screen.findByRole("link", { name: "Frontend engineer" }),
  ).toBeInTheDocument();
  expect(await service.listJobs("a")).toHaveLength(1);
});
it("opening Apply does not mark applied; recording a date does", async () => {
  const user = userEvent.setup();
  const job = await service.createJob(
    "a",
    {
      title: "Engineer",
      company: "Acme",
      applyUrl: "https://example.com",
      location: "",
      description: "",
    },
    "job",
  );
  render(<JobDetail jobId={job.id} />);
  const apply = await screen.findByRole("link", { name: /Open application/ });
  expect(apply).toHaveAttribute("href", "https://example.com");
  await user.click(apply);
  expect((await service.getApplication("a", job.id)).status).toBe("saved");
  await user.selectOptions(
    screen.getByLabelText("Application status"),
    "applied",
  );
  await user.type(screen.getByLabelText("Application date"), "2026-10-11");
  await user.click(screen.getByRole("button", { name: "Save progress" }));
  await waitFor(async () =>
    expect(await service.getApplication("a", job.id)).toMatchObject({
      status: "applied",
      appliedOn: "2026-10-11",
    }),
  );
});
it("retains the stored status and offers refresh when another tab changes it", async () => {
  const user = userEvent.setup();
  const job = await service.createJob(
    "a",
    {
      title: "Engineer",
      company: "Acme",
      applyUrl: "https://example.com",
      location: "",
      description: "",
    },
    "job",
  );
  render(<JobDetail jobId={job.id} />);
  await screen.findByLabelText("Application status");
  await service.updateApplication("a", job.id, {
    status: "interviewing",
    appliedOn: "2026-10-10",
    notes: "",
    submittedResumeVersionId: null,
    expectedRevision: 0,
    requestId: "other-tab",
  });
  await user.selectOptions(
    screen.getByLabelText("Application status"),
    "preparing",
  );
  await user.click(screen.getByRole("button", { name: "Save progress" }));
  expect(await screen.findByRole("alert")).toHaveTextContent(/another tab/);
  expect((await service.getApplication("a", job.id)).status).toBe(
    "interviewing",
  );
  await user.click(
    screen.getByRole("button", { name: "Refresh latest version" }),
  );
  await waitFor(() =>
    expect(screen.getByLabelText("Application status")).toHaveValue(
      "interviewing",
    ),
  );
});
it("shows a retryable failure without claiming the change was saved", async () => {
  const user = userEvent.setup();
  const job = await service.createJob(
    "a",
    {
      title: "Engineer",
      company: "Acme",
      applyUrl: "https://example.com",
      location: "",
      description: "",
    },
    "job",
  );
  render(<JobDetail jobId={job.id} />);
  await screen.findByLabelText("Application status");
  vi.stubGlobal("fetch", async () => {
    throw new Error("Offline");
  });
  await user.selectOptions(
    screen.getByLabelText("Application status"),
    "ready",
  );
  await user.click(screen.getByRole("button", { name: "Save progress" }));
  expect(await screen.findByRole("alert")).toHaveTextContent(
    /retry|connection/i,
  );
  expect((await service.getApplication("a", job.id)).status).toBe("saved");
  expect(screen.getByRole("button", { name: "Save progress" })).toBeEnabled();
});
it("an empty account has an actionable empty state without sample jobs", async () => {
  render(<Dashboard mode="dashboard" />);
  expect(
    await screen.findByRole("button", { name: "Add your first job" }),
  ).toBeInTheDocument();
  expect(
    screen.queryByRole("link", { name: "Frontend engineer" }),
  ).not.toBeInTheDocument();
  expect(await service.listJobs("a")).toEqual([]);
});
it("recovers a committed save after response loss without duplicate history", async () => {
  const user = userEvent.setup();
  const job = await service.createJob(
    "a",
    {
      title: "Engineer",
      company: "Acme",
      applyUrl: "https://example.com",
      location: "",
      description: "",
    },
    "job",
  );
  render(<JobDetail jobId={job.id} />);
  await screen.findByLabelText("Application status");
  const requests: string[] = [];
  let lost = false;
  vi.stubGlobal("fetch", async (path: string, options?: RequestInit) => {
    const response = await handleApi(
      new Request("https://site.test" + path, {
        ...options,
        headers: { origin: "https://site.test" },
      }),
      "a",
      database.db,
    );
    if (options?.method === "PATCH") {
      requests.push(String(options.body));
      if (!lost) {
        lost = true;
        throw new Error("Response lost after commit");
      }
    }
    return response;
  });
  await user.selectOptions(
    screen.getByLabelText("Application status"),
    "ready",
  );
  await user.click(screen.getByRole("button", { name: "Save progress" }));
  expect(await screen.findByRole("alert")).toHaveTextContent(
    /couldn.t confirm/i,
  );
  expect((await service.getApplication("a", job.id)).status).toBe("ready");
  await user.click(screen.getByRole("button", { name: "Save progress" }));
  await waitFor(() =>
    expect(screen.getByText("Progress saved.")).toBeInTheDocument(),
  );
  expect(requests).toHaveLength(2);
  expect(requests[0]).toBe(requests[1]);
  expect(await service.listEvents("a", job.id)).toHaveLength(2);
});
it("clears an incorrect application date when returning a job to Saved", async () => {
  const user = userEvent.setup();
  const job = await service.createJob(
    "a",
    {
      title: "Engineer",
      company: "Acme",
      applyUrl: "https://example.com",
      location: "",
      description: "",
    },
    "job",
  );
  await service.updateApplication("a", job.id, {
    status: "applied",
    appliedOn: "2026-10-11",
    notes: "",
    submittedResumeVersionId: null,
    expectedRevision: 0,
    requestId: "applied",
  });
  render(<JobDetail jobId={job.id} />);
  await screen.findByLabelText("Application date");
  await user.selectOptions(
    screen.getByLabelText("Application status"),
    "saved",
  );
  await user.clear(screen.getByLabelText("Application date"));
  await user.click(screen.getByRole("button", { name: "Save progress" }));
  await waitFor(async () =>
    expect((await service.getApplication("a", job.id)).appliedOn).toBeNull(),
  );
});
