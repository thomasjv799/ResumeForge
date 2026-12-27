"use server";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { env } from "@/lib/env";
import { safeNext } from "@/lib/next-path";
import { LOCAL_COOKIE, NEXT_COOKIE, cookieOptions, supabase } from "@/lib/session";

const DAY = 24 * 60 * 60;

export async function signIn(form: FormData) {
  const next = safeNext(form.get("next") as string | null);
  const jar = await cookies();
  if (env.local) {
    const answer = await fetch(`${env.backend}/api/v1/local/sign-in`, { method: "POST", cache: "no-store" }).catch(() => null);
    if (!answer?.ok) redirect("/login?problem=1");
    jar.set(LOCAL_COOKIE, (await answer.json()).token, cookieOptions(7 * DAY));
    redirect(next);
  }
  jar.set(NEXT_COOKIE, next, cookieOptions(600));
  const { data, error } = await (await supabase()).auth.signInWithOAuth({
    provider: "google",
    options: { redirectTo: new URL("/auth/callback", env.site).href, skipBrowserRedirect: true },
  });
  redirect(error || !data.url ? "/login?problem=1" : data.url);
}

export async function signOut() {
  if (env.local) (await cookies()).delete(LOCAL_COOKIE);
  else await (await supabase()).auth.signOut({ scope: "local" });
  redirect("/");
}

export async function answerConnection(form: FormData) {
  if (env.local) redirect("/dashboard");
  const { oauth } = (await supabase()).auth;
  const id = String(form.get("id"));
  const options = { skipBrowserRedirect: true };
  const { data, error } = form.get("answer") === "allow" ? await oauth.approveAuthorization(id, options) : await oauth.denyAuthorization(id, options);
  redirect(error || !data ? "/settings" : data.redirect_url);
}
