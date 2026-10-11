import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { openDatabase } from "./database";
import { PipelineService } from "../lib/pipeline/service";
import { handleApi } from "../lib/pipeline/api";

export const jobInput = {
  title: "Engineer",
  company: "Acme",
  location: "Remote",
  applyUrl: "https://example.com/apply",
  description: "Build useful tools.",
};
describe("owned job records", () => {
  let database: ReturnType<typeof openDatabase>;
  let service: PipelineService;
  beforeEach(() => {
    database = openDatabase();
    database.migrate();
    service = new PipelineService(database.db);
  });
  afterEach(() => database.close());
  it("stores and isolates records and denies cross-user deletion", async () => {
    const job = await service.createJob("a", jobInput, "request-one");
    expect(await service.getJob("a", job.id)).toMatchObject(jobInput);
    expect(await service.listJobs("b")).toEqual([]);
    expect(await service.getJob("b", job.id)).toBeNull();
    await expect(service.deleteJob("b", job.id, 0)).rejects.toMatchObject({
      status: 404,
    });
    expect(await service.getJob("a", job.id)).not.toBeNull();
  });
  it("deduplicates a repeated create and rejects a changed payload", async () => {
    const first = await service.createJob("a", jobInput, "request-one");
    expect(await service.createJob("a", jobInput, "request-one")).toEqual(
      first,
    );
    expect(await service.listJobs("a")).toHaveLength(1);
    await expect(
      service.createJob(
        "a",
        { ...jobInput, title: "Different" },
        "request-one",
      ),
    ).rejects.toMatchObject({ status: 409 });
  });
  it("rejects unsafe URLs and excessive text", async () => {
    await expect(
      service.createJob(
        "a",
        { ...jobInput, applyUrl: "javascript:alert(1)" },
        "req",
      ),
    ).rejects.toMatchObject({ status: 400 });
    await expect(
      service.createJob(
        "a",
        { ...jobInput, description: "x".repeat(50_001) },
        "req",
      ),
    ).rejects.toMatchObject({ status: 400 });
  });
  it("protects API identity, ownership, request size and origin", async () => {
    expect(
      (
        await handleApi(
          new Request("https://site.test/api/jobs"),
          null,
          database.db,
        )
      ).status,
    ).toBe(401);
    const job = await service.createJob("a", jobInput, "request-one");
    expect(
      (
        await handleApi(
          new Request(`https://site.test/api/jobs/${job.id}`),
          "b",
          database.db,
        )
      ).status,
    ).toBe(404);
    expect(
      (
        await handleApi(
          new Request("https://site.test/api/jobs", {
            method: "POST",
            headers: { origin: "https://evil.test" },
            body: "{}",
          }),
          "a",
          database.db,
        )
      ).status,
    ).toBe(403);
    expect(
      (
        await handleApi(
          new Request("https://site.test/api/jobs", {
            method: "POST",
            headers: { origin: "https://site.test" },
            body: "x".repeat(1_000_001),
          }),
          "a",
          database.db,
        )
      ).status,
    ).toBe(413);
  });
});
