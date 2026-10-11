import { ApiError } from "./contracts";
export async function api<T>(path: string, options?: RequestInit): Promise<T> {
  let response: Response;
  try {
    response = await fetch(path, {
      ...options,
      cache: "no-store",
      headers: { "Content-Type": "application/json", ...options?.headers },
    });
  } catch {
    throw new ApiError(
      0,
      "offline",
      "We couldn’t confirm the result. Check your connection and retry; changes may already be saved.",
    );
  }
  const parsed: unknown = await response.json().catch(() => null);
  const body =
    parsed && typeof parsed === "object"
      ? (parsed as { data: T; error?: { code?: string; message?: string } })
      : null;
  if (!response.ok)
    throw new ApiError(
      response.status,
      body?.error?.code ?? "service_error",
      body?.error?.message ?? "Unable to complete this action. Please retry.",
    );
  if (!body || !("data" in body))
    throw new ApiError(
      502,
      "invalid_response",
      "Unexpected response. Please refresh and retry.",
    );
  return body.data;
}
export function messageFor(error: unknown) {
  return error instanceof Error
    ? error.message
    : "Unable to complete this action. Please retry.";
}
export function mutationId(
  ref: { current: { payload: string; key: string } },
  value: unknown,
) {
  const payload = JSON.stringify(value);
  if (ref.current.payload !== payload)
    ref.current = { payload, key: crypto.randomUUID() };
  return ref.current.key;
}
