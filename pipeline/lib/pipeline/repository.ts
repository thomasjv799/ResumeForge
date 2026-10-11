import {
  ApiError,
  type Job,
  type Application,
  type StatusEvent,
  type ResumeVersion,
} from "./contracts";
export interface Statement {
  bind(...values: unknown[]): Statement;
  first<T>(): Promise<T | null>;
  all<T>(): Promise<{ results: T[] }>;
  run(): Promise<{ meta: { changes?: number } }>;
}
export interface SqlDatabase {
  prepare(sql: string): Statement;
  batch(statements: Statement[]): Promise<unknown[]>;
}
export class Repository {
  constructor(public db: SqlDatabase) {}
  statement(sql: string, ...values: unknown[]) {
    return this.db.prepare(sql).bind(...values);
  }
  async getJob(owner: string, id: string): Promise<Job | null> {
    const row = await this.statement(
      "SELECT data FROM jobs WHERE owner_id=? AND id=?",
      owner,
      id,
    ).first<{ data: string }>();
    return row ? JSON.parse(row.data) : null;
  }
  async listJobs(owner: string): Promise<Job[]> {
    const rows = await this.statement(
      "SELECT data FROM jobs WHERE owner_id=? ORDER BY created_at DESC, id",
      owner,
    ).all<{ data: string }>();
    return rows.results.map((row) => JSON.parse(row.data));
  }
  async replay<T>(
    owner: string,
    key: string,
    fingerprint: string,
  ): Promise<T | null> {
    const row = await this.statement(
      "SELECT fingerprint, response FROM mutation_requests WHERE owner_id=? AND request_id=?",
      owner,
      key,
    ).first<{ fingerprint: string; response: string }>();
    if (!row) return null;
    if (row.fingerprint !== fingerprint)
      throw new ApiError(
        409,
        "request_conflict",
        "This save request was already used. Refresh and try again.",
      );
    return JSON.parse(row.response);
  }
  async createJob(job: Job, key: string, fingerprint: string) {
    const application: Application = {
      jobId: job.id,
      status: "saved",
      appliedOn: null,
      notes: "",
      submittedResumeVersionId: null,
      revision: 0,
    };
    const event: StatusEvent = {
      id: crypto.randomUUID(),
      jobId: job.id,
      from: null,
      to: "saved",
      createdAt: job.createdAt,
    };
    await this.db.batch([
      this.statement(
        "INSERT INTO jobs (id,owner_id,data,revision,created_at) SELECT ?,?,?,0,? WHERE NOT EXISTS (SELECT 1 FROM mutation_requests WHERE owner_id=? AND request_id=?)",
        job.id,
        job.ownerId,
        JSON.stringify(job),
        job.createdAt,
        job.ownerId,
        key,
      ),
      this.statement(
        "INSERT INTO applications (job_id,owner_id,data,revision,last_mutation) SELECT id,owner_id,?,0,? FROM jobs WHERE id=? AND owner_id=?",
        JSON.stringify(application),
        key,
        job.id,
        job.ownerId,
      ),
      this.statement(
        "INSERT INTO status_events (id,job_id,owner_id,data,sequence) SELECT ?,id,owner_id,?,0 FROM jobs WHERE id=? AND owner_id=?",
        event.id,
        JSON.stringify(event),
        job.id,
        job.ownerId,
      ),
      this.statement(
        "INSERT OR IGNORE INTO mutation_requests (owner_id,request_id,fingerprint,response,job_id) SELECT ?,?,?,?,id FROM jobs WHERE id=? AND owner_id=?",
        job.ownerId,
        key,
        fingerprint,
        JSON.stringify(job),
        job.id,
        job.ownerId,
      ),
    ]);
    return this.replay<Job>(job.ownerId, key, fingerprint);
  }
  async getApplication(owner: string, id: string): Promise<Application | null> {
    const row = await this.statement(
      "SELECT data FROM applications WHERE owner_id=? AND job_id=?",
      owner,
      id,
    ).first<{ data: string }>();
    return row ? JSON.parse(row.data) : null;
  }
  async listEvents(owner: string, id: string): Promise<StatusEvent[]> {
    const rows = await this.statement(
      "SELECT data FROM status_events WHERE owner_id=? AND job_id=? ORDER BY sequence",
      owner,
      id,
    ).all<{ data: string }>();
    return rows.results.map((row) => JSON.parse(row.data));
  }
  async updateApplication(
    owner: string,
    next: Application,
    previous: Application,
    key: string,
    fingerprint: string,
  ) {
    const event: StatusEvent = {
      id: crypto.randomUUID(),
      jobId: next.jobId,
      from: previous.status,
      to: next.status,
      createdAt: new Date().toISOString(),
    };
    const statements = [
      this.statement(
        "UPDATE applications SET data=?,revision=revision+1,last_mutation=? WHERE owner_id=? AND job_id=? AND revision=? AND NOT EXISTS (SELECT 1 FROM mutation_requests WHERE owner_id=? AND request_id=?)",
        JSON.stringify(next),
        key,
        owner,
        next.jobId,
        previous.revision,
        owner,
        key,
      ),
    ];
    if (next.status !== previous.status)
      statements.push(
        this.statement(
          "INSERT INTO status_events (id,job_id,owner_id,data,sequence) SELECT ?,job_id,owner_id,?,revision FROM applications WHERE owner_id=? AND job_id=? AND last_mutation=? AND NOT EXISTS (SELECT 1 FROM mutation_requests WHERE owner_id=? AND request_id=?)",
          event.id,
          JSON.stringify(event),
          owner,
          next.jobId,
          key,
          owner,
          key,
        ),
      );
    statements.push(
      this.statement(
        "UPDATE jobs SET data=json_set(data,'$.revision',revision+1,'$.updatedAt',?),revision=revision+1 WHERE owner_id=? AND id=? AND EXISTS (SELECT 1 FROM applications WHERE owner_id=? AND job_id=? AND last_mutation=?) AND NOT EXISTS (SELECT 1 FROM mutation_requests WHERE owner_id=? AND request_id=?)",
        event.createdAt,
        owner,
        next.jobId,
        owner,
        next.jobId,
        key,
        owner,
        key,
      ),
    );
    statements.push(
      this.statement(
        "INSERT OR IGNORE INTO mutation_requests (owner_id,request_id,fingerprint,response,job_id) SELECT owner_id,?,?,data,job_id FROM applications WHERE owner_id=? AND job_id=? AND last_mutation=?",
        key,
        fingerprint,
        owner,
        next.jobId,
        key,
      ),
    );
    await this.db.batch(statements);
    const result = await this.replay<Application>(owner, key, fingerprint);
    if (!result)
      throw new ApiError(
        409,
        "stale_revision",
        "This application changed in another tab. Refresh to see the latest version.",
      );
    return result;
  }
  async deleteJob(owner: string, id: string, expectedRevision: number) {
    const result = await this.statement(
      "DELETE FROM jobs WHERE owner_id=? AND id=? AND revision=?",
      owner,
      id,
      expectedRevision,
    ).run();
    if (!result.meta.changes)
      throw new ApiError(
        409,
        "stale_revision",
        "This job changed. Refresh before deleting it.",
      );
  }
  async saveResumeVersion(
    owner: string,
    version: ResumeVersion,
    key: string,
    fingerprint: string,
  ) {
    await this.db.batch([
      this.statement(
        "INSERT INTO resume_versions (id,job_id,owner_id,data,created_at) SELECT ?,id,owner_id,?,? FROM jobs WHERE id=? AND owner_id=? AND NOT EXISTS (SELECT 1 FROM mutation_requests WHERE owner_id=? AND request_id=?)",
        version.id,
        JSON.stringify(version),
        version.createdAt,
        version.jobId,
        owner,
        owner,
        key,
      ),
      this.statement(
        "UPDATE jobs SET data=json_set(data,'$.revision',revision+1,'$.updatedAt',?),revision=revision+1 WHERE owner_id=? AND id=? AND EXISTS (SELECT 1 FROM resume_versions WHERE id=?)",
        version.createdAt,
        owner,
        version.jobId,
        version.id,
      ),
      this.statement(
        "INSERT OR IGNORE INTO mutation_requests (owner_id,request_id,fingerprint,response,job_id) SELECT owner_id,?,?,data,job_id FROM resume_versions WHERE id=? AND owner_id=?",
        key,
        fingerprint,
        version.id,
        owner,
      ),
    ]);
    return this.replay<ResumeVersion>(owner, key, fingerprint);
  }
  async getResumeVersion(
    owner: string,
    id: string,
  ): Promise<ResumeVersion | null> {
    const row = await this.statement(
      "SELECT data FROM resume_versions WHERE owner_id=? AND id=?",
      owner,
      id,
    ).first<{ data: string }>();
    return row ? JSON.parse(row.data) : null;
  }
  async listResumeVersions(
    owner: string,
    jobId: string,
  ): Promise<ResumeVersion[]> {
    const rows = await this.statement(
      "SELECT data FROM resume_versions WHERE owner_id=? AND job_id=? ORDER BY created_at DESC,id",
      owner,
      jobId,
    ).all<{ data: string }>();
    return rows.results.map((row) => JSON.parse(row.data));
  }
}
