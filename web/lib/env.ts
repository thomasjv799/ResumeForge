import "server-only";

/** Read when used, not when built, so one image works with any settings. */
export const env = {
  get backend() { return process.env.BACKEND_URL || "http://localhost:8000"; },
  get site() { return process.env.SITE_URL || "http://localhost:8080"; },
  get local() { return process.env.AUTH_MODE === "local"; },
  get supabaseUrl() { return process.env.SUPABASE_URL || ""; },
  get supabaseKey() { return process.env.SUPABASE_PUBLISHABLE_KEY || ""; },
  get secureCookies() { return this.site.startsWith("https://"); },
};
