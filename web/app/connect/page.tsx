import type { Metadata } from "next";
import { notFound, redirect } from "next/navigation";
import { answerConnection } from "@/app/actions";
import { Logo } from "@/components/logo";
import { env } from "@/lib/env";
import { supabase } from "@/lib/session";

export const metadata: Metadata = { title: "Connect an app" };

/** Supabase sends people here when an AI app asks to use their account. */
export default async function Connect({ searchParams }: { searchParams: Promise<{ authorization_id?: string }> }) {
  const { authorization_id: id } = await searchParams;
  if (env.local || !id) notFound();
  const { data, error } = await (await supabase()).auth.oauth.getAuthorizationDetails(id);
  if (error || !data) notFound();
  if (!("authorization_id" in data)) redirect(data.redirect_url); // already allowed before
  return (
    <main className="grid min-h-dvh place-items-center px-5">
      <div className="panel w-full max-w-md p-8">
        <Logo />
        <h1 className="mt-8 text-xl break-words">Let {data.client.name || "this app"} use your account?</h1>
        <p className="mt-3 text-sm text-muted">It can read your resumes and jobs, suggest edits, save new versions and update applications. It can&apos;t accept an edit that adds a claim.</p>
        <dl className="mt-4 space-y-2 text-sm">
          <div><dt className="text-muted">Your account</dt><dd className="break-words">{data.user.email}</dd></div>
          <div><dt className="text-muted">Sends you back to</dt><dd className="break-all">{new URL(data.redirect_uri).origin}</dd></div>
        </dl>
        <p className="mt-4 text-sm text-muted">Only allow this if you just started it yourself.</p>
        <form action={answerConnection} className="mt-6 flex gap-2">
          <input type="hidden" name="id" value={id} />
          <button name="answer" value="allow" className="btn btn-primary grow">Allow</button>
          <button name="answer" value="deny" className="btn grow">Don&apos;t allow</button>
        </form>
      </div>
    </main>
  );
}
