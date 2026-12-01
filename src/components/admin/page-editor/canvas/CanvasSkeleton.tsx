import { memo } from "react";

const bar = "rounded-md bg-border/70";

/** Shimmering page placeholder shown the moment the editor opens, until the preview frame is ready. */
export const CanvasSkeleton = memo(function CanvasSkeleton({ ready }: { ready: boolean }) {
  return (
    <div
      aria-hidden={ready}
      role={ready ? undefined : "status"}
      aria-label={ready ? undefined : "Loading your page"}
      className={`absolute inset-0 z-10 overflow-hidden rounded-lg bg-surface transition-opacity duration-300 motion-reduce:transition-none ${ready ? "pointer-events-none opacity-0" : "opacity-100"}`}
    >
      <div className="relative motion-safe:animate-pulse">
        <div className="flex items-center justify-between border-b border-border px-6 py-4">
          <div className={`${bar} h-5 w-28`} />
          <div className="flex gap-4">
            <div className={`${bar} h-3 w-14`} />
            <div className={`${bar} h-3 w-14`} />
            <div className={`${bar} h-3 w-14`} />
          </div>
        </div>
        <div className="flex flex-col items-center gap-4 bg-surface-muted px-6 py-20">
          <div className={`${bar} h-8 w-2/3 max-w-md`} />
          <div className={`${bar} h-4 w-1/2 max-w-sm`} />
          <div className="mt-2 h-10 w-36 rounded-lg bg-border" />
        </div>
        <div className="grid grid-cols-2 gap-4 px-6 py-10 sm:grid-cols-4">
          {[0, 1, 2, 3].map((i) => (
            <div key={i} className="space-y-2">
              <div className="aspect-square rounded-lg bg-border/70" />
              <div className={`${bar} h-3 w-3/4`} />
              <div className={`${bar} h-3 w-1/3`} />
            </div>
          ))}
        </div>
        <div className="space-y-3 px-6 pb-10">
          <div className={`${bar} h-4 w-full`} />
          <div className={`${bar} h-4 w-5/6`} />
          <div className={`${bar} h-4 w-2/3`} />
        </div>
      </div>
      <span className="sr-only">Loading your page...</span>
    </div>
  );
});
