import { z } from "zod";
export class ApiError extends Error {
  constructor(
    public status: number,
    public code: string,
    message: string,
  ) {
    super(message);
  }
}
export const jobSchema = z.object({
  title: z.string().trim().min(1).max(200),
  company: z.string().trim().min(1).max(200),
  location: z.string().trim().max(200),
  description: z.string().max(50_000),
  applyUrl: z
    .string()
    .trim()
    .max(2048)
    .url()
    .refine((value) => {
      const url = new URL(value);
      return (
        ["https:", "http:"].includes(url.protocol) &&
        !url.username &&
        !url.password
      );
    }, "Use an HTTP or HTTPS application link without credentials."),
});
export type JobInput = z.infer<typeof jobSchema>;
export type Job = JobInput & {
  id: string;
  ownerId: string;
  createdAt: string;
  updatedAt: string;
  revision: number;
};
export function validate<T>(schema: z.ZodType<T>, input: unknown): T {
  const result = schema.safeParse(input);
  if (!result.success)
    throw new ApiError(
      400,
      "invalid_input",
      result.error.issues
        .map((issue) => `${issue.path.join(".") || "Input"}: ${issue.message}`)
        .join("; "),
    );
  return result.data;
}
export function requestKey(value: unknown) {
  return validate(
    z
      .string()
      .min(1)
      .max(100)
      .regex(/^[\w-]+$/),
    value,
  );
}
export function revisionValue(value: unknown) {
  return validate(z.number().int().min(0), value);
}

export const statuses = [
  "saved",
  "preparing",
  "ready",
  "applied",
  "interviewing",
  "selected",
  "rejected",
  "withdrawn",
] as const;
export type ApplicationStatus = (typeof statuses)[number];
export const statusLabels: Record<ApplicationStatus, string> = {
  saved: "Saved",
  preparing: "Preparing",
  ready: "Ready to apply",
  applied: "Applied / waiting",
  interviewing: "Interviewing",
  selected: "Selected",
  rejected: "Rejected",
  withdrawn: "Withdrawn",
};
export type Application = {
  jobId: string;
  status: ApplicationStatus;
  appliedOn: string | null;
  notes: string;
  submittedResumeVersionId: string | null;
  revision: number;
};
export type StatusEvent = {
  id: string;
  jobId: string;
  from: ApplicationStatus | null;
  to: ApplicationStatus;
  createdAt: string;
};
export type PipelineItem = { job: Job; application: Application };
const calendarDate = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/)
  .refine((value) => {
    const date = new Date(value + "T00:00:00Z");
    return (
      Number.isFinite(date.getTime()) &&
      date.toISOString().slice(0, 10) === value
    );
  }, "Choose a valid calendar date.");
export const applicationSchema = z.object({
  status: z.enum(statuses),
  appliedOn: calendarDate.nullable().optional(),
  notes: z.string().max(10_000),
  submittedResumeVersionId: z.string().uuid().nullable(),
  expectedRevision: z.number().int().min(0),
  requestId: z
    .string()
    .min(1)
    .max(100)
    .regex(/^[\w-]+$/),
});
export type ApplicationUpdate = z.infer<typeof applicationSchema>;
export type ResumeVersion = {
  id: string;
  jobId: string;
  fileName: string;
  originalText: string;
  approvedText: string;
  createdAt: string;
};
export const resumeSchema = z.object({
  fileName: z.string().min(1).max(255),
  originalText: z.string().min(1).max(100_000),
  approvedText: z.string().trim().min(1).max(100_000),
  requestId: z
    .string()
    .min(1)
    .max(100)
    .regex(/^[\w-]+$/),
});
