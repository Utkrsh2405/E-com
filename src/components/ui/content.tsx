import Link from "next/link";
import type { ReactNode } from "react";
import { Alert } from "./Alert";
import { cn } from "./cn";

/** Small breadcrumb trail for nested admin pages. */
export function Breadcrumbs({ items }: { items: { label: string; href?: string }[] }) {
  return (
    <nav aria-label="Breadcrumb" className="mb-3 text-[13px] text-muted">
      <ol className="flex flex-wrap items-center gap-1.5">
        {items.map((it, i) => (
          <li key={i} className="flex items-center gap-1.5">
            {i > 0 && <span aria-hidden="true">/</span>}
            {it.href ? (
              <Link href={it.href} className="rounded hover:text-text hover:underline">{it.label}</Link>
            ) : (
              <span aria-current="page" className="text-text">{it.label}</span>
            )}
          </li>
        ))}
      </ol>
    </nav>
  );
}

/** Inline text-style action (link or button look) for table rows. */
export const rowAction =
  "inline-flex h-8 items-center rounded-md px-2 text-[13px] font-medium text-text hover:bg-surface-muted " +
  "focus-visible:outline-2 focus-visible:outline-offset-0 focus-visible:outline-ring disabled:opacity-50";
export const rowActionDanger = cn(rowAction, "text-danger hover:bg-danger-soft");

/** Form feedback line: success / error. */
export function FormMsg({ ok, error }: { ok?: ReactNode; error?: ReactNode }) {
  if (error) return <Alert tone="danger">{error}</Alert>;
  if (ok) return <Alert tone="success">{ok}</Alert>;
  return null;
}

/** Sticky-ish footer row holding a form's actions. */
export function FormActions({ children, className }: { children: ReactNode; className?: string }) {
  return <div className={cn("flex flex-wrap items-center gap-3", className)}>{children}</div>;
}
