import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";
import { env } from "@/lib/env";
import { LOCAL_COOKIE, cookieOptions } from "@/lib/session";

const OPEN = ["/", "/login", "/auth/callback"];

/** Keeps the sign-in fresh and sends signed-out visitors to the sign-in page. The backend still checks every call. */
export async function proxy(request: NextRequest) {
  const { pathname, search } = request.nextUrl;
  let response = NextResponse.next({ request });
  let signedIn = env.local && request.cookies.has(LOCAL_COOKIE);
  if (!env.local && env.supabaseUrl) {
    const client = createServerClient(env.supabaseUrl, env.supabaseKey, {
      cookieOptions: cookieOptions(),
      cookies: {
        getAll: () => request.cookies.getAll(),
        setAll: (changes) => {
          for (const { name, value } of changes) request.cookies.set(name, value);
          response = NextResponse.next({ request });
          for (const { name, value, options } of changes) response.cookies.set(name, value, options);
        },
      },
    });
    signedIn = Boolean((await client.auth.getClaims()).data);
  }
  if (!signedIn && !OPEN.includes(pathname) && !pathname.startsWith("/api/")) {
    return NextResponse.redirect(new URL(`/login?next=${encodeURIComponent(pathname + search)}`, env.site));
  }
  return response;
}

export const config = { matcher: ["/((?!_next/static|_next/image|api/health|icon.svg|favicon.ico).*)"] };
