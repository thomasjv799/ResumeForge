import { ApiError, jobSchema, requestKey, revisionValue, validate, type Job } from './contracts'
import { Repository, type SqlDatabase } from './repository'
export class PipelineService {
  readonly repository: Repository
  constructor(db: SqlDatabase) { this.repository = new Repository(db) }
  async createJob(owner: string, raw: unknown, requestId: string): Promise<Job> {
    const input = validate(jobSchema, raw)
    const key = requestKey(requestId)
    const fingerprint = JSON.stringify(['createJob', input])
    const existing = await this.repository.replay<Job>(owner, key, fingerprint)
    if (existing) return existing
    const now = new Date().toISOString()
    const job = { ...input, id: crypto.randomUUID(), ownerId: owner, createdAt: now, updatedAt: now, revision: 0 }
    const saved = await this.repository.createJob(job, key, fingerprint)
    if (!saved) throw new ApiError(503, 'save_failed', 'Your job could not be saved. Please retry.')
    return saved
  }
  getJob(owner: string, id: string) { return this.repository.getJob(owner, id) }
  listJobs(owner: string) { return this.repository.listJobs(owner) }
  async requireJob(owner: string, id: string) {
    const job = await this.getJob(owner, id)
    if (!job) throw new ApiError(404, 'not_found', 'Job not found.')
    return job
  }
  async deleteJob(owner: string, id: string, expectedRevision: number) {
    await this.requireJob(owner, id)
    return this.repository.deleteJob(owner, id, revisionValue(expectedRevision))
  }
}
