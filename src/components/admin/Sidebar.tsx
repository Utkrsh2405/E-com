"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useCallback, useEffect, useMemo, useRef, useSyncExternalStore } from "react";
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

const SB_KEY = "admin-sidebar-collapsed";
// Groups that are open. Everything else stays folded so the menu fits on one screen.
const GROUPS_KEY = "admin-sidebar-open";
const DEFAULT_OPEN = '["Overview"]';

function subscribeGroups(cb: () => void) {
  window.addEventListener("admin-sbg-change", cb);
  window.addEventListener("storage", cb);
  return () => {
    window.removeEventListener("admin-sbg-change", cb);
    window.removeEventListener("storage", cb);
  };
}
const subscribeNever = () => () => {};
const readGroups = () => {
  try {
    return localStorage.getItem(GROUPS_KEY) ?? DEFAULT_OPEN;
  } catch {
    return DEFAULT_OPEN;
  }
};
function parseGroups(raw: string): string[] {
  try {
    const v = JSON.parse(raw);
    return Array.isArray(v) ? v.filter((x): x is string => typeof x === "string") : [];
  } catch {
    return [];
  }
}
function writeGroups(next: string[]) {
  try {
    localStorage.setItem(GROUPS_KEY, JSON.stringify(next));
  } catch {}
  window.dispatchEvent(new Event("admin-sbg-change"));
}

function subscribeRail(cb: () => void) {
  window.addEventListener("admin-sb-change", cb);
  return () => window.removeEventListener("admin-sb-change", cb);
}
const railSnapshot = () => document.documentElement.getAttribute("data-sb") === "c";

/** Collapsed-rail state lives on <html data-sb> (set by an inline script before paint, so no flash). */
export function useRailCollapsed() {
  const collapsed = useSyncExternalStore(subscribeRail, railSnapshot, () => false);
  // The inline script does not run on soft navigations into /admin, so apply the stored value once on mount.
  useEffect(() => {
    try {
      if (!document.documentElement.hasAttribute("data-sb") && localStorage.getItem(SB_KEY) === "1") {
        document.documentElement.setAttribute("data-sb", "c");
        window.dispatchEvent(new Event("admin-sb-change"));
      }
    } catch {}
  }, []);
  const toggle = useCallback(() => {
    const next = !railSnapshot();
    if (next) document.documentElement.setAttribute("data-sb", "c");
    else document.documentElement.removeAttribute("data-sb");
    try {
      localStorage.setItem(SB_KEY, next ? "1" : "0");
    } catch {}
    try {
      document.cookie = `${SB_KEY}=${next ? "1" : "0"}; path=/; max-age=31536000; samesite=lax`;
    } catch {}
    window.dispatchEvent(new Event("admin-sb-change"));
  }, []);
  return { collapsed, toggle };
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
  const { collapsed, toggle } = useRailCollapsed();
  const rawGroups = useSyncExternalStore(subscribeGroups, readGroups, () => DEFAULT_OPEN);
  const openGroups = useMemo(() => parseGroups(rawGroups), [rawGroups]);
  const mounted = useSyncExternalStore(subscribeNever, () => true, () => false);
  const currentGroup = groups.find((g) => g.items.some((i) => i.href === current))?.label;

  // The group holding the current page is opened on load and whenever navigation enters it.
  useEffect(() => {
    if (!currentGroup) return;
    const opened = parseGroups(readGroups());
    // Moving to another section folds the ones left open, so the menu stays short.
    if (!opened.includes(currentGroup)) writeGroups([currentGroup]);
  }, [currentGroup]);
  const toggleGroup = (label: string) => {
    const opened = parseGroups(readGroups());
    writeGroups(opened.includes(label) ? opened.filter((x) => x !== label) : [...opened, label]);
  };

  // Ctrl/Cmd+B toggles the desktop rail (ignored while typing so editor "bold" keeps working).
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (!(e.ctrlKey || e.metaKey) || e.altKey || e.shiftKey || e.key.toLowerCase() !== "b") return;
      const t = e.target as HTMLElement | null;
      if (t && (t.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName))) return;
      e.preventDefault();
      toggle();
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [toggle]);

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
          "admin-aside fixed inset-y-0 left-0 z-50 flex w-64 flex-col border-r border-border bg-surface transition-transform duration-200",
          open ? "translate-x-0" : "max-lg:invisible max-lg:-translate-x-full",
          "lg:translate-x-0",
        )}
      >
        <div className="sb-head flex h-14 shrink-0 items-center justify-between border-b border-border px-4">
          <Link href="/admin" onClick={onClose} title="Store Admin" className="flex items-center gap-2.5 rounded-lg">
            <BrandMark />
            <span className="sb-label text-[15px] font-semibold tracking-tight text-text">Store Admin</span>
          </Link>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close menu"
            className="flex h-8 w-8 items-center justify-center rounded-lg text-muted hover:bg-surface-muted lg:hidden"
          >
            <Icon name="close" />
          </button>
          <button
            type="button"
            onClick={toggle}
            aria-label={collapsed ? "Expand sidebar" : "Collapse sidebar"}
            aria-expanded={!collapsed}
            aria-controls="admin-sidebar"
            title={`${collapsed ? "Expand" : "Collapse"} sidebar (Ctrl+B)`}
            className="sb-toggle hidden h-8 w-8 items-center justify-center rounded-lg text-muted hover:bg-surface-muted hover:text-text lg:flex"
          >
            <Icon name="chevronsLeft" className={cn("h-[18px] w-[18px]", mounted && "transition-transform", collapsed && "rotate-180")} />
          </button>
        </div>

        <nav aria-label="Admin navigation" className="flex-1 space-y-0.5 overflow-y-auto overflow-x-hidden px-3 py-3">
          <Link
            href="/admin"
            onClick={onClose}
            title="Home"
            aria-current={pathname === "/admin" ? "page" : undefined}
            className={cn(
              "flex h-9 items-center gap-3 rounded-lg px-3 text-sm font-medium transition-colors",
              pathname === "/admin" ? "bg-accent-soft text-accent-soft-foreground" : "text-text hover:bg-surface-muted",
            )}
          >
            <Icon name="home" className={cn("h-[18px] w-[18px] shrink-0", pathname === "/admin" ? "text-accent" : "text-muted")} />
            <span className="sb-label">Home</span>
          </Link>
          {groups.map((g, gi) => {
            const isOpen = openGroups.includes(g.label);
            const listId = `sb-group-${gi}`;
            return (
            <div key={g.label} className="sb-group">
              <button
                type="button"
                onClick={() => toggleGroup(g.label)}
                aria-expanded={isOpen}
                aria-controls={listId}
                className="sb-group-btn mb-0.5 flex h-9 w-full items-center gap-3 rounded-lg px-3 text-sm font-medium text-text transition-colors hover:bg-surface-muted"
              >
                <Icon name={g.icon} className={cn("h-[18px] w-[18px] shrink-0", g.label === currentGroup ? "text-accent" : "text-muted")} />
                <span className="flex-1 truncate text-left">{g.label}</span>
                <Icon name="chevronDown" className={cn("h-3.5 w-3.5 text-muted transition-transform", !isOpen && "-rotate-90")} />
              </button>
              <div className="sb-divider mx-2 my-1 hidden border-t border-border" aria-hidden="true" />
              <ul id={listId} hidden={!isOpen} className="sb-items mb-2 ml-[21px] space-y-0.5 border-l border-border pl-3">
                {g.items.map((i) => {
                  const active = i.href === current;
                  return (
                    <li key={i.href}>
                      <Link
                        href={i.href}
                        onClick={onClose}
                        aria-current={active ? "page" : undefined}
                        title={i.label}
                        className={cn(
                          "group relative flex h-8 items-center gap-3 rounded-lg px-3 text-[13px] font-medium transition-colors",
                          active
                            ? "bg-accent-soft text-accent-soft-foreground"
                            : "text-muted hover:bg-surface-muted hover:text-text",
                        )}
                      >
                        <Icon name={i.icon} className={cn("sb-icon h-[18px] w-[18px] shrink-0", active ? "text-accent" : "text-muted group-hover:text-text")} />
                        <span className="sb-label truncate">{i.label}</span>
                      </Link>
                    </li>
                  );
                })}
              </ul>
            </div>
            );
          })}
        </nav>

        <div className="shrink-0 border-t border-border p-3">
          <Link
            href="/"
            target="_blank"
            rel="noopener"
            title="View storefront"
            className="flex h-9 items-center gap-3 rounded-lg px-3 text-sm font-medium text-muted transition-colors hover:bg-surface-muted hover:text-text"
          >
            <Icon name="external" />
            <span className="sb-label">View storefront</span>
          </Link>
        </div>
      </aside>
    </>
  );
}
