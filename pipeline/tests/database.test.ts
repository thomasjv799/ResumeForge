import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { expect, it } from "vitest";
import { openDatabase } from "./database";
import { PipelineService } from "../lib/pipeline/service";
it("keeps a saved job when the database connection is replaced", async () => {
  const folder = mkdtempSync(join(tmpdir(), "pipeline-test-"));
  try {
    const path = join(folder, "db.sqlite");
    const first = openDatabase(path);
    first.migrate();
    const job = await new PipelineService(first.db).createJob(
      "owner",
      {
        title: "Engineer",
        company: "Acme",
        location: "",
        applyUrl: "https://example.com",
        description: "",
      },
      "req",
    );
    first.close();
    const second = openDatabase(path);
    expect(
      await new PipelineService(second.db).getJob("owner", job.id),
    ).toMatchObject({ title: "Engineer" });
    second.close();
  } finally {
    rmSync(folder, { recursive: true, force: true });
  }
});
