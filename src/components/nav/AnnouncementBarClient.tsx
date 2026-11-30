"use client";

import { usePathname } from "next/navigation";
import { useEffect, useState, useSyncExternalStore } from "react";
import { formatCountdown, isScheduleActive, matchesShowOn, messageSetVersion, type AnnouncementConfig } from "@/lib/site/announcement";
import { AnnouncementStrip } from "./AnnouncementBarView";

const EVT = "announcement:dismissed";
const storageKey = (v: string) => `announcement-dismissed:${v}`;

/** Client enhancements: schedule, page filter, rotation (pausable), countdown and per-message-set dismissal. */
export function AnnouncementBarClient({ config }: { config: AnnouncementConfig }) {
  const pathname = usePathname() ?? "/";
  const [i, setI] = useState(0);
  const [paused, setPaused] = useState(false);
  const [now, setNow] = useState<number | null>(null);
  const msgs = config.messages;
  const version = messageSetVersion(msgs);
  const cd = config.countdown?.enabled && config.countdown.endsAt ? Date.parse(config.countdown.endsAt) : NaN;

  const dismissed = useSyncExternalStore(
    (cb) => {
      window.addEventListener(EVT, cb);
      return () => window.removeEventListener(EVT, cb);
    },
    () => {
      try {
        return localStorage.getItem(storageKey(version)) === "1";
      } catch {
        return false;
      }
    },
    () => false,
  );

  useEffect(() => {
    const tick = () => setNow(Date.now());
    tick();
    const t = setInterval(tick, Number.isNaN(cd) ? 30000 : 1000);
    return () => clearInterval(t);
  }, [cd]);

  useEffect(() => {
    if (msgs.length < 2 || paused) return;
    if (window.matchMedia?.("(prefers-reduced-motion: reduce)").matches) return;
    const t = setInterval(() => setI((n) => (n + 1) % msgs.length), config.rotateEverySeconds * 1000);
    return () => clearInterval(t);
  }, [msgs.length, paused, config.rotateEverySeconds]);

  if (!msgs.length) return null;
  if (!matchesShowOn(config.showOn, pathname)) return null;
  if (now !== null && !isScheduleActive(config, new Date(now))) return null;
  if (config.dismissible && dismissed) return null;

  const left = now !== null && !Number.isNaN(cd) ? formatCountdown(cd - now) : null;
  const showCd = left && !left.done;
  const m = msgs[i % msgs.length];
  const pause = () => setPaused(true);
  const resume = () => setPaused(false);

  return (
    <AnnouncementStrip
      message={m}
      style={config.style}
      countdownLabel={showCd ? config.countdown?.label : undefined}
      countdownText={showCd ? left.text : undefined}
      onMouseEnter={pause}
      onMouseLeave={resume}
      onFocus={pause}
      onBlur={resume}
      onDismiss={
        config.dismissible
          ? () => {
              try {
                localStorage.setItem(storageKey(version), "1");
              } catch {
                /* ignore */
              }
              window.dispatchEvent(new Event(EVT));
            }
          : undefined
      }
    />
  );
}
