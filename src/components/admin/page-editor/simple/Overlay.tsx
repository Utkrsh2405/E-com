"use client";

import { useId, useRef, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { cn } from "@/components/ui";
import { Ico } from "../icons";
import { useModal } from "../useModal";

/** Shared accessible overlay for the Simple-mode dialogs and drawers (focus trap, Esc, labelled). */
export function Overlay({
  title,
  onClose,
  children,
  footer,
  variant = "dialog",
  z = 100,
  size = "max-w-2xl",
}: {
  title: string;
  onClose: () => void;
  children: ReactNode;
  footer?: ReactNode;
  variant?: "dialog" | "drawer" | "full";
  z?: number;
  size?: string;
}) {
  const titleId = useId();
  const ref = useRef<HTMLDivElement>(null);
  useModal(ref, onClose);
  const place = variant === "drawer" ? "justify-end" : "items-end justify-center sm:items-center sm:p-6";
  const box =
    variant === "drawer"
      ? "h-dvh w-full max-w-md border-l"
      : variant === "full"
        ? "h-dvh w-full"
        : cn("max-h-[90dvh] w-full rounded-t-xl border sm:rounded-xl", size);
  return createPortal(
    <div style={{ zIndex: z }} className={cn("fixed inset-0 flex bg-black/50", variant === "full" ? "" : place)} onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div ref={ref} role="dialog" aria-modal="true" aria-labelledby={titleId} className={cn("app-scope flex flex-col overflow-hidden border-border bg-surface! text-text shadow-xl", box)}>
        <div className="flex items-center justify-between gap-3 border-b border-border px-4 py-3">
          <h2 id={titleId} className="text-lg font-semibold">
            {title}
          </h2>
          <button type="button" aria-label="Close" onClick={onClose} className="rounded-md p-1.5 text-muted hover:bg-surface-muted hover:text-text focus-visible:outline-2 focus-visible:outline-ring">
            <Ico name="x" className="h-5 w-5" />
          </button>
        </div>
        <div className="min-h-0 flex-1 overflow-y-auto">{children}</div>
        {footer && <div className="flex flex-wrap items-center justify-end gap-2 border-t border-border px-4 py-3">{footer}</div>}
      </div>
    </div>,
    document.body,
  );
}
