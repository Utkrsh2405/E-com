"use client";

import { useCallback, useEffect, useId, useLayoutEffect, useRef, useState, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { cn } from "@/components/ui";
import { Icon } from "../canvas/icons";

export type MenuItem = {
  label: string;
  /** One short line of explanation. */
  desc?: string;
  icon?: string;
  onSelect?: () => void;
  href?: string;
  danger?: boolean;
  disabled?: boolean;
};
export type MenuGroup = { heading?: string; items: MenuItem[] };

type Props = {
  label: string;
  groups: MenuGroup[];
  trigger: (p: { open: boolean; props: Record<string, unknown> }) => ReactNode;
  width?: number;
};

/** Accessible popup menu (portal, fixed position so list scrollers never clip it). Arrow keys, Home/End, Esc, focus return. */
export function PopMenu({ label, groups, trigger, width = 300 }: Props) {
  const [open, setOpen] = useState(false);
  const [pos, setPos] = useState<{ top?: number; bottom?: number; left: number } | null>(null);
  const [anchor, setAnchor] = useState<HTMLElement | null>(null);
  const menuRef = useRef<HTMLDivElement>(null);
  const id = useId();

  const close = useCallback((refocus = true) => {
    setOpen(false);
    if (refocus) anchor?.focus();
  }, [anchor]);

  useLayoutEffect(() => {
    if (!open || !anchor) return;
    const r = anchor.getBoundingClientRect();
    const left = Math.max(8, Math.min(window.innerWidth - width - 8, r.right - width));
    // eslint-disable-next-line react-hooks/set-state-in-effect -- positioning after measuring the trigger
    setPos(r.bottom > window.innerHeight * 0.6 ? { bottom: window.innerHeight - r.top + 6, left } : { top: r.bottom + 6, left });
  }, [open, width, anchor]);

  useEffect(() => {
    if (!open) return;
    menuRef.current?.querySelector<HTMLElement>('[role="menuitem"]:not([aria-disabled="true"])')?.focus();
    const down = (e: MouseEvent) => {
      const t = e.target as Node;
      if (!menuRef.current?.contains(t) && !anchor?.contains(t)) close(false);
    };
    const away = () => close(false);
    document.addEventListener("mousedown", down);
    window.addEventListener("resize", away);
    return () => {
      document.removeEventListener("mousedown", down);
      window.removeEventListener("resize", away);
    };
  }, [open, close, anchor]);

  const onKey = (e: React.KeyboardEvent) => {
    const els = Array.from(menuRef.current?.querySelectorAll<HTMLElement>('[role="menuitem"]:not([aria-disabled="true"])') ?? []);
    const i = els.indexOf(document.activeElement as HTMLElement);
    const go = (n: number) => {
      e.preventDefault();
      els[(n + els.length) % els.length]?.focus();
    };
    if (e.key === "ArrowDown") go(i + 1);
    else if (e.key === "ArrowUp") go(i - 1);
    else if (e.key === "Home") go(0);
    else if (e.key === "End") go(els.length - 1);
    else if (e.key === "Escape") {
      e.preventDefault();
      e.stopPropagation();
      close();
    } else if (e.key === "Tab") close(false);
  };

  const triggerProps = {
    ref: setAnchor,
    "aria-haspopup": "menu",
    "aria-expanded": open,
    "aria-controls": open ? id : undefined,
    "aria-label": label,
    onClick: () => setOpen((o) => !o),
    onKeyDown: (e: React.KeyboardEvent) => {
      if (e.key === "ArrowDown" && !open) {
        e.preventDefault();
        setOpen(true);
      }
    },
  };

  return (
    <>
      {trigger({ open, props: triggerProps })}
      {open &&
        createPortal(
          <div
            ref={menuRef}
            id={id}
            role="menu"
            aria-label={label}
            onKeyDown={onKey}
            style={{ position: "fixed", zIndex: 90, width, maxHeight: "min(70dvh, 560px)", visibility: pos ? "visible" : "hidden", ...pos }}
            className="app-scope overflow-y-auto rounded-xl border border-border bg-surface! p-1.5 text-text shadow-xl"
          >
            {groups.map((g, gi) => (
              <div key={gi} role="group" aria-label={g.heading} className={cn(gi > 0 && "mt-1 border-t border-border pt-1")}>
                {g.heading && <p className="px-2.5 pb-1 pt-1.5 text-[11px] font-semibold uppercase tracking-wide text-muted">{g.heading}</p>}
                {g.items.map((it) => {
                  const cls = cn(
                    "flex w-full items-start gap-3 rounded-lg px-2.5 py-2 text-left hover:bg-surface-muted focus-visible:bg-surface-muted focus-visible:outline-2 focus-visible:outline-ring",
                    it.danger ? "text-danger" : "text-text",
                    it.disabled && "pointer-events-none opacity-40",
                  );
                  const inner = (
                    <>
                      {it.icon && <Icon name={it.icon} className="mt-0.5 h-[18px] w-[18px] shrink-0 opacity-80" />}
                      <span className="min-w-0">
                        <span className="block text-sm font-medium leading-5">{it.label}</span>
                        {it.desc && <span className={cn("block text-xs leading-4", it.danger ? "opacity-80" : "text-muted")}>{it.desc}</span>}
                      </span>
                    </>
                  );
                  return it.href ? (
                    <a key={it.label} role="menuitem" href={it.href} target="_blank" rel="noopener noreferrer" aria-disabled={it.disabled} className={cls} onClick={() => close(false)}>
                      {inner}
                    </a>
                  ) : (
                    <button
                      key={it.label}
                      type="button"
                      role="menuitem"
                      aria-disabled={it.disabled}
                      className={cls}
                      onClick={() => {
                        close(false);
                        it.onSelect?.();
                      }}
                    >
                      {inner}
                    </button>
                  );
                })}
              </div>
            ))}
          </div>,
          document.body,
        )}
    </>
  );
}
