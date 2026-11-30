import Link from "next/link";
import { cn } from "./cn";

const base =
  "inline-flex h-8 items-center rounded-lg border border-border-strong bg-surface px-3 text-[13px] font-medium text-text transition-colors hover:bg-surface-muted focus-visible:outline-2 focus-visible:outline-ring";

/** Previous/next links. Pass null/undefined href to render the disabled state. */
export function Pagination({
  prevHref,
  nextHref,
  summary,
  className,
}: {
  prevHref?: string | null;
  nextHref?: string | null;
  summary?: string;
  className?: string;
}) {
  const disabled = cn(base, "pointer-events-none opacity-50");
  return (
    <nav aria-label="Pagination" className={cn("flex items-center justify-between gap-3 pt-4", className)}>
      <span className="text-[13px] text-muted">{summary}</span>
      <div className="flex gap-2">
        {prevHref ? <Link href={prevHref} className={base}>Previous</Link> : <span aria-disabled="true" className={disabled}>Previous</span>}
        {nextHref ? <Link href={nextHref} className={base}>Next</Link> : <span aria-disabled="true" className={disabled}>Next</span>}
      </div>
    </nav>
  );
}
