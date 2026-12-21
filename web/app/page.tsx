import Link from "next/link";
import { Logo } from "@/components/logo";

const POINTS = [
  ["Start from what you have", "Bring a LaTeX, PDF or Word resume. LaTeX files keep their own layout, line for line."],
  ["Decide every edit", "Each suggestion shows the old line, the new one and why. Nothing changes until you accept it."],
  ["Keep track after you apply", "Jobs, dates, notes and the exact resume you sent stay together."],
];

export default function Home() {
  return (
    <div className="min-h-dvh bg-white">
      <header className="mx-auto flex max-w-6xl items-center justify-between px-6 py-5">
        <Logo />
        <Link href="/dashboard" className="btn">Sign in</Link>
      </header>
      <main className="mx-auto max-w-6xl px-6">
        <div className="grid items-center gap-12 py-12 lg:grid-cols-[1.05fr_1fr] lg:py-20">
          <div>
            <h1 className="text-4xl leading-[1.1] sm:text-5xl">Fit your resume to the job. Keep every word true.</h1>
            <p className="mt-5 max-w-lg text-lg text-muted">
              Resume Forge rewords what you&apos;ve already done to match a posting, and stops at anything you never said.
            </p>
            <Link href="/dashboard" className="btn btn-primary mt-8 min-h-12 px-6 text-base">Tailor a resume</Link>
          </div>
          <figure className="panel divide-y divide-line text-sm" aria-label="Two example edits">
            <div className="space-y-2 p-5">
              <span className="badge bg-good-soft text-good">Same claim</span>
              <p>Helped move reports to <del className="bg-bad-soft text-bad">K8s</del> <ins className="bg-good-soft text-good no-underline">Kubernetes</ins>, cutting run time by 30%</p>
              <p className="text-muted">The posting says Kubernetes.</p>
            </div>
            <div className="space-y-2 p-5">
              <span className="badge bg-warn-soft text-warn">New claim</span>
              <p><del className="bg-bad-soft text-bad">Helped move</del> <ins className="bg-good-soft text-good no-underline">Led moving</ins> reports to Kubernetes, cutting run time by 30%</p>
              <p className="text-muted">Your resume says you helped. This stays out unless you confirm that you led it.</p>
            </div>
          </figure>
        </div>
        <dl className="grid gap-8 border-t border-line py-12 md:grid-cols-3">
          {POINTS.map(([title, text]) => (
            <div key={title}>
              <dt className="font-semibold">{title}</dt>
              <dd className="mt-2 text-sm leading-6 text-muted">{text}</dd>
            </div>
          ))}
        </dl>
      </main>
    </div>
  );
}
