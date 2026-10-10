import { ApiError, type Job } from './contracts'
export interface Statement {
  bind(...values: unknown[]): Statement
  first<T>(): Promise<T | null>
  all<T>(): Promise<{ results: T[] }>
  run(): Promise<{ meta: { changes?: number } }>
}
export interface SqlDatabase { prepare(sql: string): Statement; batch(statements: Statement[]): Promise<unknown[]> }
export class Repository {
  constructor(public db: SqlDatabase) {}
  statement(sql: string, ...values: unknown[]) { return this.db.prepare(sql).bind(...values) }
  async getJob(owner: string, id: string): Promise<Job | null> {
    const row = await this.statement('SELECT data FROM jobs WHERE owner_id=? AND id=?', owner, id).first<{ data: string }>()
    return row ? JSON.parse(row.data) : null
  }
  async listJobs(owner: string): Promise<Job[]> {
    const rows = await this.statement('SELECT data FROM jobs WHERE owner_id=? ORDER BY created_at DESC, id', owner).all<{ data: string }>()
    return rows.results.map(row => JSON.parse(row.data))
  }
  async replay<T>(owner: string, key: string, fingerprint: string): Promise<T | null> {
    const row = await this.statement('SELECT fingerprint, response FROM mutation_requests WHERE owner_id=? AND request_id=?', owner, key).first<{ fingerprint: string; response: string }>()
    if (!row) return null
    if (row.fingerprint !== fingerprint) throw new ApiError(409, 'request_conflict', 'This save request was already used. Refresh and try again.')
    return JSON.parse(row.response)
  }
  async createJob(job: Job, key: string, fingerprint: string) {
    await this.db.batch([
      this.statement('INSERT INTO jobs (id,owner_id,data,revision,created_at) SELECT ?,?,?,0,? WHERE NOT EXISTS (SELECT 1 FROM mutation_requests WHERE owner_id=? AND request_id=?)', job.id, job.ownerId, JSON.stringify(job), job.createdAt, job.ownerId, key),
      this.statement('INSERT OR IGNORE INTO mutation_requests (owner_id,request_id,fingerprint,response,job_id) SELECT ?,?,?,?,id FROM jobs WHERE id=? AND owner_id=?', job.ownerId, key, fingerprint, JSON.stringify(job), job.id, job.ownerId),
    ])
    return this.replay<Job>(job.ownerId, key, fingerprint)
  }
  async deleteJob(owner: string, id: string, expectedRevision: number) {
    const result = await this.statement('DELETE FROM jobs WHERE owner_id=? AND id=? AND revision=?', owner, id, expectedRevision).run()
    if (!result.meta.changes) throw new ApiError(409, 'stale_revision', 'This job changed. Refresh before deleting it.')
  }
}
