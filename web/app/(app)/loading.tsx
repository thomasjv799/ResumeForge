export default function Loading() {
  return (
    <div role="status" aria-label="Loading" className="animate-pulse space-y-4">
      <div className="h-8 w-56 rounded-lg bg-line" />
      <div className="h-28 rounded-xl bg-line" />
      <div className="h-64 rounded-xl bg-line" />
    </div>
  );
}
