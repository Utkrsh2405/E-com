"use client";

import Link from "next/link";
import { useEffect, useState, useSyncExternalStore } from "react";
import type { HeaderConfig } from "@/lib/site/header-schema";
import { safeColor } from "./header-utils";
import { CloseIcon } from "./icons";

const DISMISS_KEY = "announcement-dismissed";
const EVT = "announcement:dismissed";
const sig = (msgs: { text: string; href: string }[]) => msgs.map((m) => m.text).join("|").slice(0, 400);

/** Rotating announcement strip. Server HTML shows message #1; rotation and dismissal are client-only enhancements. */
export function AnnouncementBar({ config, preview = false }: { config: HeaderConfig["announcement"]; preview?: boolean }) {
  const [i, setI] = useState(0);
  const msgs = config.messages;

  const key = sig(msgs);
  const dismissed = useSyncExternalStore(
    (cb) => {
      window.addEventListener(EVT, cb);
      return () => window.removeEventListener(EVT, cb);
    },
    () => {
      try {
        return sessionStorage.getItem(DISMISS_KEY) === key;
      } catch {
        return false;
      }
    },
    () => false,
  );
  const hidden = !preview && config.dismissible && dismissed;

  useEffect(() => {
    if (msgs.length < 2) return;
    if (typeof window !== "undefined" && window.matchMedia?.("(prefers-reduced-motion: reduce)").matches) return;
    const t = setInterval(() => setI((n) => (n + 1) % msgs.length), config.rotateSeconds * 1000);
    return () => clearInterval(t);
  }, [msgs.length, config.rotateSeconds]);

  if (!config.enabled || !msgs.length || hidden) return null;
  const m = msgs[i % msgs.length];
  const bg = safeColor(config.bg) ?? "#111111";
  const fg = safeColor(config.fg) ?? "#ffffff";
  const link = m.href && (m.href.startsWith("/") || m.href.startsWith("https://") || m.href.startsWith("#")) ? m.href : "";

  return (
    <div style={{ backgroundColor: bg, color: fg }} className="relative text-center text-xs sm:text-sm" role="region" aria-label="Announcement">
      <div className="mx-auto max-w-6xl px-10 py-2" aria-live="polite">
        {link ? (
          link.startsWith("/") ? (
            <Link href={link} className="underline-offset-2 hover:underline">
              {m.text}
            </Link>
          ) : (
            <a href={link} className="underline-offset-2 hover:underline" {...(link.startsWith("https://") ? { rel: "noopener noreferrer" } : {})}>
              {m.text}
            </a>
          )
        ) : (
          m.text
        )}
      </div>
      {config.dismissible ? (
        <button
          type="button"
          aria-label="Dismiss announcement"
          onClick={() => {
            try {
              sessionStorage.setItem(DISMISS_KEY, key);
            } catch {
              /* ignore */
            }
            window.dispatchEvent(new Event(EVT));
          }}
          className="absolute right-2 top-1/2 inline-flex h-7 w-7 -translate-y-1/2 items-center justify-center rounded hover:bg-current/8"
        >
          <CloseIcon className="h-4 w-4" />
        </button>
      ) : null}
    </div>
  );
}
