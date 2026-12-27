"use client";

export default function ErrorPage({ reset }: { reset: () => void }) {
  return (
    <div className="panel px-6 py-12 text-center">
      <h1>This page didn&apos;t load</h1>
      <p className="mt-2 text-sm text-muted">Your work is saved. Try again in a moment.</p>
      <button className="btn btn-primary mt-5" onClick={reset}>Try again</button>
    </div>
  );
}
