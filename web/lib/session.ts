import "server-only";
import { createServerClient } from "@supabase/ssr";
import { cookies } from "next/headers";
import { env } from "./env";

export const LOCAL_COOKIE = "rf_session";
export const NEXT_COOKIE = "rf_next";

export function cookieOptions(maxAge?: number) {
  return { httpOnly: true, sameSite: "lax" as const, secure: env.secureCookies, path: "/", ...(maxAge === undefined ? {} : { maxAge }) };
}

export async function supabase() {
  const jar = await cookies();
  return createServerClient(env.supabaseUrl, env.supabaseKey, {
    cookieOptions: cookieOptions(),
    cookies: {
      getAll: () => jar.getAll(),
      setAll: (changes) => {
        try {
          for (const { name, value, options } of changes) jar.set(name, value, options);
        } catch {
          // Pages can't set cookies. proxy.ts has already refreshed them.
        }
      },
    },
  });
}

/** The token the backend checks. The browser's scripts never see it. */
export async function accessToken(): Promise<string | null> {
  if (env.local) return (await cookies()).get(LOCAL_COOKIE)?.value ?? null;
  const { data } = await (await supabase()).auth.getSession();
  return data.session?.access_token ?? null;
}
