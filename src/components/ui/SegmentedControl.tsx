import Link from "next/link";
import { cn } from "./cn";

export type SegmentedItem = { label: string; href: string; active?: boolean };

/** Link-based tabs (server-safe). Mark the current one with `active`. */
export function SegmentedControl({ items, className, label = "Sections" }: { items: SegmentedItem[]; className?: string; label?: string }) {
  return (
    <nav aria-label={label} className={cn("inline-flex max-w-full gap-0.5 overflow-x-auto rounded-lg border border-border bg-surface-muted p-0.5", className)}>
      {items.map((it) => (
        <Link
          key={it.href}
          href={it.href}
          aria-current={it.active ? "page" : undefined}
          className={cn(
            "whitespace-nowrap rounded-md px-3 py-1.5 text-[13px] font-medium transition-colors focus-visible:outline-2 focus-visible:outline-ring",
            it.active ? "bg-surface text-text shadow-card" : "text-muted hover:text-text",
          )}
        >
          {it.label}
        </Link>
      ))}
    </nav>
  );
}
