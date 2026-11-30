export default function Loading() {
  const bar = "animate-pulse rounded-lg bg-surface-muted";
  return (
    <div className="mx-auto max-w-3xl space-y-6" aria-busy="true" aria-label="Loading announcement bar">
      <div className={`${bar} h-12 w-72`} />
      <div className={`${bar} h-28`} />
      <div className={`${bar} h-56`} />
      <div className={`${bar} h-40`} />
    </div>
  );
}
