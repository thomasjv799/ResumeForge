import { z } from 'zod'
export class ApiError extends Error {
  constructor(public status: number, public code: string, message: string) { super(message) }
}
export const jobSchema = z.object({
  title: z.string().trim().min(1).max(200), company: z.string().trim().min(1).max(200),
  location: z.string().trim().max(200), description: z.string().max(50_000),
  applyUrl: z.string().trim().max(2048).url().refine(value => {
    const url = new URL(value)
    return ['https:', 'http:'].includes(url.protocol) && !url.username && !url.password
  }, 'Use an HTTP or HTTPS application link without credentials.'),
})
export type JobInput = z.infer<typeof jobSchema>
export type Job = JobInput & { id: string; ownerId: string; createdAt: string; updatedAt: string; revision: number }
export function validate<T>(schema: z.ZodType<T>, input: unknown): T {
  const result = schema.safeParse(input)
  if (!result.success) throw new ApiError(400, 'invalid_input', result.error.issues.map(issue => `${issue.path.join('.') || 'Input'}: ${issue.message}`).join('; '))
  return result.data
}
export function requestKey(value: unknown) { return validate(z.string().min(1).max(100).regex(/^[\w-]+$/), value) }
export function revisionValue(value: unknown) { return validate(z.number().int().min(0), value) }
