/** Where to go after signing in. Anything that could lead to another site becomes the dashboard. */
export function safeNext(value: string | null | undefined): string {
  if (!value || !value.startsWith("/") || value.startsWith("//") || /[\\\u0000-\u001f]/.test(value)) return "/dashboard";
  const url = new URL(value, "http://site.invalid");
  return url.host === "site.invalid" && !url.pathname.startsWith("/api/") ? url.pathname + url.search : "/dashboard";
}
