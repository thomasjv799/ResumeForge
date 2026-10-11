import {
  ApiError,
  jobSchema,
  applicationSchema,
  resumeSchema,
  requestKey,
  revisionValue,
  validate,
  type Job,
  type Application,
  type PipelineItem,
  type ResumeVersion,
} from "./contracts";
import { Repository, type SqlDatabase } from "./repository";
export class PipelineService {
  readonly repository: Repository;
  constructor(db: SqlDatabase) {
    this.repository = new Repository(db);
  }
  async createJob(
    owner: string,
    raw: unknown,
    requestId: string,
  ): Promise<Job> {
    const input = validate(jobSchema, raw);
    const key = requestKey(requestId);
    const fingerprint = JSON.stringify(["createJob", input]);
    const existing = await this.repository.replay<Job>(owner, key, fingerprint);
    if (existing) return existing;
    const now = new Date().toISOString();
    const job = {
      ...input,
      id: crypto.randomUUID(),
      ownerId: owner,
      createdAt: now,
      updatedAt: now,
      revision: 0,
    };
    const saved = await this.repository.createJob(job, key, fingerprint);
    if (!saved)
      throw new ApiError(
        503,
        "save_failed",
        "Your job could not be saved. Please retry.",
      );
    return saved;
  }
  getJob(owner: string, id: string) {
    return this.repository.getJob(owner, id);
  }
  listJobs(owner: string) {
    return this.repository.listJobs(owner);
  }
  async getApplication(owner: string, id: string) {
    await this.requireJob(owner, id);
    const application = await this.repository.getApplication(owner, id);
    if (!application)
      throw new ApiError(404, "not_found", "Application not found.");
    return application;
  }
  async listApplications(owner: string): Promise<PipelineItem[]> {
    const jobs = await this.listJobs(owner);
    return Promise.all(
      jobs.map(async (job) => ({
        job,
        application: await this.getApplication(owner, job.id),
      })),
    );
  }
  async listEvents(owner: string, id: string) {
    await this.requireJob(owner, id);
    return this.repository.listEvents(owner, id);
  }
  async updateApplication(
    owner: string,
    id: string,
    raw: unknown,
  ): Promise<Application> {
    await this.requireJob(owner, id);
    const input = validate(applicationSchema, raw);
    const fingerprint = JSON.stringify(["updateApplication", id, input]);
    const replay = await this.repository.replay<Application>(
      owner,
      input.requestId,
      fingerprint,
    );
    if (replay) return replay;
    const current = await this.getApplication(owner, id);
    if (input.submittedResumeVersionId) {
      const version = await this.repository.getResumeVersion(
        owner,
        input.submittedResumeVersionId,
      );
      if (!version || version.jobId !== id)
        throw new ApiError(
          400,
          "invalid_resume",
          "Choose a saved resume version from this job.",
        );
    }
    if (current.revision !== input.expectedRevision)
      throw new ApiError(
        409,
        "stale_revision",
        "This application changed in another tab. Refresh to see the latest version.",
      );
    const appliedOn =
      input.appliedOn === undefined ? current.appliedOn : input.appliedOn;
    if (input.status === "applied" && !appliedOn)
      throw new ApiError(
        400,
        "date_required",
        "Add the date you submitted your application.",
      );
    const next: Application = {
      jobId: id,
      status: input.status,
      appliedOn,
      notes: input.notes,
      submittedResumeVersionId: input.submittedResumeVersionId,
      revision: current.revision + 1,
    };
    return this.repository.updateApplication(
      owner,
      next,
      current,
      input.requestId,
      fingerprint,
    );
  }
  async requireJob(owner: string, id: string) {
    const job = await this.getJob(owner, id);
    if (!job) throw new ApiError(404, "not_found", "Job not found.");
    return job;
  }
  async deleteJob(owner: string, id: string, expectedRevision: number) {
    await this.requireJob(owner, id);
    return this.repository.deleteJob(
      owner,
      id,
      revisionValue(expectedRevision),
    );
  }
  async saveResumeVersion(
    owner: string,
    jobId: string,
    raw: unknown,
  ): Promise<ResumeVersion> {
    await this.requireJob(owner, jobId);
    const input = validate(resumeSchema, raw);
    const fingerprint = JSON.stringify(["saveResumeVersion", jobId, input]);
    const existing = await this.repository.replay<ResumeVersion>(
      owner,
      input.requestId,
      fingerprint,
    );
    if (existing) return existing;
    const version = {
      id: crypto.randomUUID(),
      jobId,
      fileName: input.fileName,
      originalText: input.originalText,
      approvedText: input.approvedText,
      createdAt: new Date().toISOString(),
    };
    const saved = await this.repository.saveResumeVersion(
      owner,
      version,
      input.requestId,
      fingerprint,
    );
    if (!saved)
      throw new ApiError(
        409,
        "job_changed",
        "This job was removed. Return to your opportunities.",
      );
    return saved;
  }
  async getResumeVersion(owner: string, id: string) {
    const version = await this.repository.getResumeVersion(owner, id);
    if (!version)
      throw new ApiError(404, "not_found", "Resume version not found.");
    return version;
  }
  async listResumeVersions(owner: string, jobId: string) {
    await this.requireJob(owner, jobId);
    return this.repository.listResumeVersions(owner, jobId);
  }
}
