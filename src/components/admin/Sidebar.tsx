"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useRef } from "react";
import { cn } from "@/components/ui/cn";
import { Icon } from "./icons";
import type { NavGroup } from "./nav";

/** Longest-prefix match so /admin/reports/ai highlights only "AI Reports". */
function activeHref(pathname: string, groups: NavGroup[]): string | null {
  let best: string | null = null;
  for (const g of groups)
    for (const i of g.items)
      if ((pathname === i.href || pathname.startsWith(i.href + "/")) && (!best || i.href.length > best.length)) best = i.href;
  return best;
}

export function BrandMark() {
  return (
    <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-accent text-accent-foreground" aria-hidden="true">
      <Icon name="store" className="h-[18px] w-[18px]" />
    </span>
  );
}

export function Sidebar({ groups, open, onClose }: { groups: NavGroup[]; open: boolean; onClose: () => void }) {
  const pathname = usePathname();
  const current = activeHref(pathname, groups);
  const ref = useRef<HTMLElement>(null);

  // Mobile drawer: Escape closes, Tab is trapped inside, focus moves in and is restored on close.
  useEffect(() => {
    if (!open) return;
    const prev = document.activeElement as HTMLElement | null;
    const el = ref.current;
    el?.querySelector<HTMLElement>("a,button")?.focus();
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        onClose();
        return;
      }
      if (e.key !== "Tab" || !el) return;
      const f = el.querySelectorAll<HTMLElement>("a[href],button:not([disabled])");
      if (!f.length) return;
      const first = f[0];
      const last = f[f.length - 1];
      if (e.shiftKey && document.activeElement === first) {
        e.preventDefault();
        last.focus();
      } else if (!e.shiftKey && document.activeElement === last) {
        e.preventDefault();
        first.focus();
      }
    };
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("keydown", onKey);
      prev?.focus?.();
    };
  }, [open, onClose]);

  return (
    <>
      <div
        aria-hidden="true"
        onClick={onClose}
        className={cn(
          "fixed inset-0 z-40 bg-black/50 transition-opacity lg:hidden",
          open ? "opacity-100" : "pointer-events-none opacity-0",
        )}
      />
      <aside
        ref={ref}
        id="admin-sidebar"
        aria-label="Admin"
        className={cn(
          "fixed inset-y-0 left-0 z-50 flex w-64 flex-col border-r border-border bg-surface transition-transform duration-200",
          open ? "translate-x-0" : "max-lg:invisible max-lg:-translate-x-full",
          "lg:translate-x-0",
        )}
      >
        <div className="flex h-14 shrink-0 items-center justify-between border-b border-border px-4">
          <Link href="/admin" onClick={onClose} className="flex items-center gap-2.5 rounded-lg">
            <BrandMark />
            <span className="text-[15px] font-semibold tracking-tight text-text">Store Admin</span>
          </Link>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close menu"
            className="flex h-8 w-8 items-center justify-center rounded-lg text-muted hover:bg-surface-muted lg:hidden"
          >
            <Icon name="close" />
          </button>
        </div>

        <nav aria-label="Admin navigation" className="flex-1 space-y-6 overflow-y-auto px-3 py-4">
          {groups.map((g) => (
            <div key={g.label}>
              <p className="mb-1.5 px-3 text-[11px] font-semibold uppercase tracking-wider text-muted">{g.label}</p>
              <ul className="space-y-0.5">
                {g.items.map((i) => {
                  const active = i.href === current;
                  return (
                    <li key={i.href}>
                      <Link
                        href={i.href}
                        onClick={onClose}
                        aria-current={active ? "page" : undefined}
                        className={cn(
                          "group relative flex h-9 items-center gap-3 rounded-lg px-3 text-sm font-medium transition-colors",
                          active
                            ? "bg-accent-soft text-accent-soft-foreground"
                            : "text-muted hover:bg-surface-muted hover:text-text",
                        )}
                      >
                        {active && <span className="absolute -left-3 top-1.5 bottom-1.5 w-[3px] rounded-r bg-accent" aria-hidden="true" />}
                        <Icon name={i.icon} className={cn("h-[18px] w-[18px] shrink-0", active ? "text-accent" : "text-muted group-hover:text-text")} />
                        <span className="truncate">{i.label}</span>
                      </Link>
                    </li>
                  );
                })}
              </ul>
            </div>
          ))}
        </nav>

        <div className="shrink-0 border-t border-border p-3">
          <Link
            href="/"
            target="_blank"
            rel="noopener"
            className="flex h-9 items-center gap-3 rounded-lg px-3 text-sm font-medium text-muted transition-colors hover:bg-surface-muted hover:text-text"
          >
            <Icon name="external" />
            <span>View storefront</span>
          </Link>
        </div>
      </aside>
    </>
  );
}
