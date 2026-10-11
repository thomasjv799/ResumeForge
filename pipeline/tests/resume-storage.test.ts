import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { openDatabase } from "./database";
import { PipelineService } from "../lib/pipeline/service";
describe("job-linked resume versions", () => {
  let database: ReturnType<typeof openDatabase>;
  let service: PipelineService;
  let jobId: string;
  const content = {
    fileName: "resume.txt",
    originalText: "Original resume facts with enough readable content.",
    approvedText: "Approved wording with the same facts and readable content.",
    requestId: "resume-one",
  };
  beforeEach(async () => {
    database = openDatabase();
    database.migrate();
    service = new PipelineService(database.db);
    jobId = (
      await service.createJob(
        "a",
        {
          title: "Engineer",
          company: "Acme",
          location: "",
          applyUrl: "https://example.com",
          description: "",
        },
        "job-one",
      )
    ).id;
  });
  afterEach(() => database.close());
  it("saves immutable originals and approved text and deduplicates retries", async () => {
    const saved = await service.saveResumeVersion("a", jobId, content);
    expect(saved).toMatchObject({
      originalText: content.originalText,
      approvedText: content.approvedText,
      jobId,
    });
    expect(await service.saveResumeVersion("a", jobId, content)).toEqual(saved);
    expect(
      await new PipelineService(database.db).listResumeVersions("a", jobId),
    ).toHaveLength(1);
    await service.saveResumeVersion("a", jobId, {
      ...content,
      approvedText: "Another approved version.",
      requestId: "resume-two",
    });
    expect(await service.getResumeVersion("a", saved.id)).toEqual(saved);
    await expect(service.getResumeVersion("b", saved.id)).rejects.toMatchObject(
      { status: 404 },
    );
    await expect(
      service.saveResumeVersion("b", jobId, content),
    ).rejects.toMatchObject({ status: 404 });
  });
  it("only permits a submitted version from the same job", async () => {
    const saved = await service.saveResumeVersion("a", jobId, content);
    const other = (
      await service.createJob(
        "a",
        {
          title: "Other role",
          company: "Acme",
          location: "",
          applyUrl: "https://example.com",
          description: "",
        },
        "job-two",
      )
    ).id;
    const update = {
      status: "applied",
      appliedOn: "2026-10-11",
      notes: "",
      expectedRevision: 0,
      requestId: "apply",
      submittedResumeVersionId: saved.id,
    };
    await expect(
      service.updateApplication("a", other, update),
    ).rejects.toMatchObject({ status: 400 });
    expect(await service.updateApplication("a", jobId, update)).toMatchObject({
      submittedResumeVersionId: saved.id,
    });
  });
  it("deleting a job removes its versions and history", async () => {
    const saved = await service.saveResumeVersion("a", jobId, content);
    const job = await service.requireJob("a", jobId);
    await service.deleteJob("a", jobId, job.revision);
    await expect(service.getResumeVersion("a", saved.id)).rejects.toMatchObject(
      { status: 404 },
    );
    const rows = await database.db
      .prepare("SELECT COUNT(*) AS count FROM status_events")
      .first<{ count: number }>();
    expect(rows?.count).toBe(0);
  });
});
