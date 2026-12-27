import Link from "next/link";

export default function NotFound() {
  return (
    <main className="mx-auto max-w-md px-6 py-24 text-center">
      <h1>We couldn&apos;t find that</h1>
      <p className="mt-2 text-sm text-muted">It may have been deleted, or the link is wrong.</p>
      <Link href="/dashboard" className="btn btn-primary mt-5">Go to the dashboard</Link>
    </main>
  );
}
