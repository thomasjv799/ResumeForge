import { cookies } from "next/headers";
import { NextResponse, type NextRequest } from "next/server";
import { env } from "@/lib/env";
import { safeNext } from "@/lib/next-path";
import { NEXT_COOKIE, supabase } from "@/lib/session";

/** Google sends people back here with a one-time code. */
export async function GET(request: NextRequest) {
  const code = request.nextUrl.searchParams.get("code");
  if (env.local || !code) return NextResponse.redirect(new URL("/login?problem=1", env.site));
  const { error } = await (await supabase()).auth.exchangeCodeForSession(code);
  const jar = await cookies();
  const next = safeNext(jar.get(NEXT_COOKIE)?.value);
  jar.delete(NEXT_COOKIE);
  return NextResponse.redirect(new URL(error ? "/login?problem=1" : next, env.site));
}
