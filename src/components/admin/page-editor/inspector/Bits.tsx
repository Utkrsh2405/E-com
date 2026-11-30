"use client";

import type { ReactNode } from "react";
import { cn } from "@/components/ui";
import { DEVICE_LABEL, type Device } from "./style-model";

/** Inherited/overridden dot + "reset to inherited" button for a field editable per device. Renders nothing on desktop. */
export function Inherit({ device, overridden, onReset, label, children }: { device: Device; overridden: boolean; onReset: () => void; label: string; children: ReactNode }) {
  if (device === "desktop") return <>{children}</>;
  return (
    <div className="relative">
      <div className="mb-1 flex items-center justify-between gap-2">
        <span className="inline-flex items-center gap-1.5 text-[11px] text-muted">
          <span aria-hidden="true" className={cn("h-2 w-2 rounded-full", overridden ? "bg-accent" : "border border-border-strong")} />
          {overridden ? `Overridden for ${DEVICE_LABEL[device]}` : "Inherited"}
        </span>
        {overridden && (
          <button
            type="button"
            onClick={onReset}
            aria-label={`Reset ${label} to inherited value`}
            className="rounded px-1.5 py-0.5 text-[11px] font-medium text-accent hover:bg-accent-soft focus-visible:outline-2 focus-visible:outline-ring"
          >
            Reset
          </button>
        )}
      </div>
      {children}
    </div>
  );
}

export function DeviceBanner({ device }: { device: Device }) {
  if (device === "desktop") return null;
  return (
    <div role="status" className="rounded-lg border border-accent/40 bg-accent-soft px-3 py-2 text-xs text-text">
      <strong className="font-semibold">Editing for {DEVICE_LABEL[device]}.</strong> Spacing, alignment, text size and layout changes here only apply to {device === "mobile" ? "screens up to 639px" : "screens up to 1023px"}. Other
      settings apply to every device.
    </div>
  );
}
