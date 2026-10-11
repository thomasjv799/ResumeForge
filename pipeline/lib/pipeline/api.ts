import { ApiError } from "./contracts";
import { PipelineService } from "./service";
import type { SqlDatabase } from "./repository";
const json = (data: unknown, status = 200) =>
  Response.json(data, { status, headers: { "Cache-Control": "no-store" } });
async function readBody(request: Request) {
  const reader = request.body?.getReader();
  if (!reader)
    throw new ApiError(400, "invalid_input", "A request body is required.");
  const chunks: Uint8Array[] = [];
  let length = 0;
  while (true) {
    const { value, done } = await reader.read();
    if (done) break;
    length += value.byteLength;
    if (length > 1_000_000) {
      await reader.cancel();
      throw new ApiError(413, "too_large", "This request is too large.");
    }
    chunks.push(value);
  }
  const buffer = new Uint8Array(length);
  let offset = 0;
  for (const chunk of chunks) {
    buffer.set(chunk, offset);
    offset += chunk.length;
  }
  try {
    const body = JSON.parse(new TextDecoder().decode(buffer));
    if (!body || typeof body !== "object" || Array.isArray(body))
      throw new Error();
    return body;
  } catch {
    throw new ApiError(400, "invalid_json", "Please send a valid JSON object.");
  }
}
export async function handleApi(
  request: Request,
  owner: string | null,
  db?: SqlDatabase,
) {
  try {
    if (!owner)
      throw new ApiError(
        401,
        "sign_in_required",
        "Please sign in to open your pipeline.",
      );
    if (!db)
      throw new ApiError(
        503,
        "storage_unavailable",
        "Storage is temporarily unavailable. Please try again.",
      );
    const url = new URL(request.url);
    const mutation = !["GET", "HEAD"].includes(request.method);
    if (mutation && request.headers.get("origin") !== url.origin)
      throw new ApiError(
        403,
        "invalid_origin",
        "Please make changes from this app.",
      );
    const body = mutation ? await readBody(request) : null;
    const service = new PipelineService(db);
    const resumesMatch = url.pathname.match(/^\/api\/jobs\/([\w-]+)\/resumes$/);
    if (resumesMatch) {
      if (request.method === "GET")
        return json({
          data: await service.listResumeVersions(owner, resumesMatch[1]),
        });
      if (request.method === "POST")
        return json(
          {
            data: await service.saveResumeVersion(owner, resumesMatch[1], body),
          },
          201,
        );
    }
    const resumeMatch = url.pathname.match(/^\/api\/resumes\/([\w-]+)$/);
    if (resumeMatch && request.method === "GET")
      return json({
        data: await service.getResumeVersion(owner, resumeMatch[1]),
      });
    if (url.pathname === "/api/applications" && request.method === "GET")
      return json({ data: await service.listApplications(owner) });
    const applicationMatch = url.pathname.match(
      /^\/api\/jobs\/([\w-]+)\/application$/,
    );
    if (applicationMatch) {
      const id = applicationMatch[1];
      if (request.method === "GET")
        return json({
          data: {
            application: await service.getApplication(owner, id),
            events: await service.listEvents(owner, id),
          },
        });
      if (request.method === "PATCH")
        return json({ data: await service.updateApplication(owner, id, body) });
    }
    const match = url.pathname.match(/^\/api\/jobs(?:\/([\w-]+))?$/);
    if (match) {
      const id = match[1];
      if (request.method === "GET")
        return json({
          data: id
            ? await service.requireJob(owner, id)
            : await service.listJobs(owner),
        });
      if (request.method === "POST" && !id)
        return json(
          { data: await service.createJob(owner, body.job, body.requestId) },
          201,
        );
      if (request.method === "DELETE" && id) {
        await service.deleteJob(owner, id, body.expectedRevision);
        return json({ data: null });
      }
    }
    throw new ApiError(404, "not_found", "This action was not found.");
  } catch (error) {
    if (error instanceof ApiError)
      return json(
        { error: { code: error.code, message: error.message } },
        error.status,
      );
    return json(
      {
        error: {
          code: "service_error",
          message: "Something went wrong. Please retry.",
        },
      },
      500,
    );
  }
}
