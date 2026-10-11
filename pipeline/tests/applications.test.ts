import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { openDatabase } from "./database";
import { PipelineService } from "../lib/pipeline/service";

describe("application lifecycle", () => {
  let database: ReturnType<typeof openDatabase>;
  let service: PipelineService;
  let id: string;
  const input = {
    status: "applied",
    appliedOn: "2026-10-11",
    notes: "Submitted on company site",
    submittedResumeVersionId: null,
    expectedRevision: 0,
    requestId: "apply-one",
  };
  beforeEach(async () => {
    database = openDatabase();
    database.migrate();
    service = new PipelineService(database.db);
    id = (
      await service.createJob(
        "a",
        {
          title: "Engineer",
          company: "Acme",
          location: "",
          applyUrl: "https://example.com",
          description: "",
        },
        "job",
      )
    ).id;
  });
  afterEach(() => database.close());
  it("starts Saved and records dated status history", async () => {
    expect(await service.getApplication("a", id)).toMatchObject({
      status: "saved",
      revision: 0,
      appliedOn: null,
    });
    expect(await service.listEvents("a", id)).toHaveLength(1);
    const applied = await service.updateApplication("a", id, input);
    expect(applied).toMatchObject({
      status: "applied",
      appliedOn: "2026-10-11",
      revision: 1,
    });
    await service.updateApplication("a", id, {
      ...input,
      status: "interviewing",
      appliedOn: undefined,
      expectedRevision: 1,
      requestId: "interview",
    });
    expect(await service.getApplication("a", id)).toMatchObject({
      status: "interviewing",
      appliedOn: "2026-10-11",
    });
    expect((await service.listEvents("a", id)).map((e) => e.to)).toEqual([
      "saved",
      "applied",
      "interviewing",
    ]);
  });
  it("requires a real date, rejects stale updates and isolates history", async () => {
    await expect(
      service.updateApplication("a", id, { ...input, appliedOn: null }),
    ).rejects.toMatchObject({ status: 400 });
    await expect(
      service.updateApplication("a", id, { ...input, appliedOn: "2026-02-30" }),
    ).rejects.toMatchObject({ status: 400 });
    await service.updateApplication("a", id, input);
    await expect(
      service.updateApplication("a", id, { ...input, requestId: "stale" }),
    ).rejects.toMatchObject({ status: 409 });
    await expect(service.listEvents("b", id)).rejects.toMatchObject({
      status: 404,
    });
  });
  it("deduplicates retries and notes do not invent status events", async () => {
    const first = await service.updateApplication("a", id, input);
    expect(await service.updateApplication("a", id, input)).toEqual(first);
    expect(await service.listEvents("a", id)).toHaveLength(2);
    await service.updateApplication("a", id, {
      ...input,
      notes: "Follow up next week",
      expectedRevision: 1,
      requestId: "notes",
    });
    expect(await service.listEvents("a", id)).toHaveLength(2);
    await expect(
      service.updateApplication("a", id, {
        ...input,
        notes: "Different",
        expectedRevision: 2,
      }),
    ).rejects.toMatchObject({ status: 409 });
  });
  it("allows only one competing revision update", async () => {
    const results = await Promise.allSettled([
      service.updateApplication("a", id, input),
      service.updateApplication("a", id, {
        ...input,
        requestId: "competing",
        status: "interviewing",
      }),
    ]);
    expect(results.filter((r) => r.status === "fulfilled")).toHaveLength(1);
    expect(results.find((r) => r.status === "rejected")).toMatchObject({
      reason: { status: 409 },
    });
    expect(await service.listEvents("a", id)).toHaveLength(2);
  });
});
