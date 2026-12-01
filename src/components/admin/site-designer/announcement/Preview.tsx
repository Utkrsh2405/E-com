"use client";

import { useEffect, useState } from "react";
import { AnnouncementStrip } from "@/components/nav/AnnouncementBarView";
import { formatCountdown, isScheduleActive, type AnnouncementConfig } from "@/lib/site/announcement";

/** Live preview of the bar on a mini store header. Shows the real storefront strip. */
export function Preview({ config }: { config: AnnouncementConfig }) {
  const [device, setDevice] = useState<"desktop" | "phone">("desktop");
  const [idx, setIdx] = useState(0);
  const [now, setNow] = useState<number | null>(null);
  const msgs = config.messages.filter((m) => m.text.trim());
  const cd = config.countdown?.enabled && config.countdown.endsAt ? Date.parse(config.countdown.endsAt) : NaN;

  useEffect(() => {
    const tick = () => setNow(Date.now());
    tick();
    const t = setInterval(tick, 1000);
    return () => clearInterval(t);
  }, []);
  useEffect(() => {
    if (msgs.length < 2 || window.matchMedia?.("(prefers-reduced-motion: reduce)").matches) return;
    const t = setInterval(() => setIdx((n) => n + 1), config.rotateEverySeconds * 1000);
    return () => clearInterval(t);
  }, [msgs.length, config.rotateEverySeconds]);

  const m = msgs.length ? msgs[idx % msgs.length] : null;
  const left = now !== null && !Number.isNaN(cd) ? formatCountdown(cd - now) : null;
  const scheduledOut = now !== null && !isScheduleActive(config, new Date(now));
  const off = !config.enabled;

  return (
    <section aria-label="Live preview" className="overflow-hidden rounded-xl border border-border bg-surface-muted">
      <div className="flex items-center justify-between border-b border-border bg-surface px-3 py-2">
        <p className="text-sm font-medium text-text">Live preview</p>
        <div role="group" aria-label="Preview size" className="inline-flex rounded-lg bg-surface-muted p-0.5 text-xs">
          {(["desktop", "phone"] as const).map((d) => (
            <button
              key={d}
              type="button"
              aria-pressed={device === d}
              onClick={() => setDevice(d)}
              className={`rounded-md px-3 py-1 font-medium capitalize focus-visible:outline-2 focus-visible:outline-ring ${device === d ? "bg-surface text-text shadow-sm" : "text-muted hover:text-text"}`}
            >
              {d === "desktop" ? "Computer" : "Phone"}
            </button>
          ))}
        </div>
      </div>
      <div className="flex justify-center p-3 sm:p-4">
        <div className={`w-full overflow-hidden rounded-lg border border-border bg-white shadow-sm transition-[max-width] duration-200 motion-reduce:transition-none ${device === "phone" ? "max-w-[320px]" : "max-w-full"}`}>
          <div className={off || scheduledOut ? "opacity-40" : ""}>
            {m ? (
              <AnnouncementStrip
                message={m}
                style={config.style}
                compact={device === "phone"}
                countdownLabel={left && !left.done ? config.countdown?.label : undefined}
                countdownText={left && !left.done ? left.text : undefined}
                onDismiss={config.dismissible ? () => {} : undefined}
              />
            ) : (
              <div className="flex min-h-9 items-center justify-center bg-neutral-100 text-xs text-neutral-500">Your message will appear here</div>
            )}
          </div>
          <div className="flex items-center justify-between border-b border-neutral-200 px-4 py-3 text-neutral-800" aria-hidden="true">
            <span className="text-sm font-semibold">Your store</span>
            <span className="flex gap-3">
              {(device === "phone" ? [1] : [1, 2, 3]).map((n) => (
                <span key={n} className="h-2 w-10 rounded-full bg-neutral-200" />
              ))}
            </span>
          </div>
          <div className="h-12 bg-neutral-50" aria-hidden="true" />
        </div>
      </div>
      {off || scheduledOut ? (
        <p className="border-t border-border bg-surface px-3 py-2 text-xs text-muted">
          {off ? "The bar is turned off, so visitors will not see it." : "Outside your schedule, so visitors will not see it right now."}
        </p>
      ) : msgs.length > 1 ? (
        <p className="border-t border-border bg-surface px-3 py-2 text-xs text-muted">
          Showing message {(idx % msgs.length) + 1} of {msgs.length}. Messages rotate by themselves.
        </p>
      ) : null}
    </section>
  );
}
