import type { Metadata } from "next";
import Link from "next/link";
import { signIn } from "@/app/actions";
import { Logo } from "@/components/logo";
import { env } from "@/lib/env";
import { safeNext } from "@/lib/next-path";

export const metadata: Metadata = { title: "Sign in" };

export default async function LoginPage({ searchParams }: { searchParams: Promise<{ next?: string; problem?: string }> }) {
  const { next, problem } = await searchParams;
  return (
    <main className="grid min-h-dvh place-items-center px-5">
      <div className="panel w-full max-w-sm p-8">
        <Link href="/"><Logo /></Link>
        <h1 className="mt-8 text-xl">Sign in</h1>
        <p className="mt-2 text-sm text-muted">
          {env.local
            ? "This copy runs only on this computer, so you're signed in as a made-up person, Alex Rivera."
            : "Your resumes and applications are private to your account."}
        </p>
        {problem && <p role="alert" className="mt-4 rounded-lg bg-bad-soft px-3 py-2 text-sm text-bad">Signing in didn&apos;t work. Please try again.</p>}
        <form action={signIn} className="mt-6">
          <input type="hidden" name="next" value={safeNext(next)} />
          <button className="btn btn-primary w-full">{env.local ? "Continue as Alex" : "Continue with Google"}</button>
        </form>
      </div>
    </main>
  );
}
