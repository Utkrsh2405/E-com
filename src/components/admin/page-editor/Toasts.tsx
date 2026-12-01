"use client";

import { useCallback, useRef, useState } from "react";
import { cn } from "@/components/ui";
import { Ico } from "./icons";

export type Toast = { id: number; kind: "ok" | "err" | "info"; text: string; action?: { label: string; run: () => void } };

export function useToasts() {
  const [toasts, setToasts] = useState<Toast[]>([]);
  const seq = useRef(0);
  const dismiss = useCallback((id: number) => setToasts((t) => t.filter((x) => x.id !== id)), []);
  const push = useCallback(
    (t: Omit<Toast, "id">, ms = 5000) => {
      const id = ++seq.current;
      setToasts((cur) => [...cur.slice(-3), { ...t, id }]);
      setTimeout(() => dismiss(id), t.action ? Math.max(ms, 7000) : ms);
      return id;
    },
    [dismiss],
  );
  return { toasts, push, dismiss };
}

export function Toasts({ toasts, onDismiss }: { toasts: Toast[]; onDismiss: (id: number) => void }) {
  return (
    <div className="pointer-events-none fixed bottom-4 left-1/2 z-[90] flex w-[min(92vw,26rem)] -translate-x-1/2 flex-col gap-2" role="region" aria-label="Notifications" aria-live="polite">
      {toasts.map((t) => (
        <div
          key={t.id}
          role={t.kind === "err" ? "alert" : "status"}
          className={cn(
            "pointer-events-auto flex items-start gap-3 rounded-lg border px-3 py-2.5 text-sm shadow-lg",
            t.kind === "ok" && "border-success/40 bg-success-soft text-success",
            t.kind === "err" && "border-danger/40 bg-danger-soft text-danger",
            t.kind === "info" && "border-border bg-surface text-text",
          )}
        >
          <span className="min-w-0 flex-1 break-words">{t.text}</span>
          {t.action && (
            <button
              type="button"
              onClick={() => {
                t.action?.run();
                onDismiss(t.id);
              }}
              className="shrink-0 font-semibold underline"
            >
              {t.action.label}
            </button>
          )}
          <button type="button" aria-label="Dismiss" onClick={() => onDismiss(t.id)} className="shrink-0 opacity-70 hover:opacity-100">
            <Ico name="x" className="h-4 w-4" />
          </button>
        </div>
      ))}
    </div>
  );
}
