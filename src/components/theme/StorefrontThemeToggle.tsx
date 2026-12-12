"use client";

import { useCallback, useEffect, useState } from "react";
import { STORE_THEME_ATTR, STORE_THEME_KEY, isThemePref, themeAttr, type ThemePref } from "@/lib/theme";

function readPref(): ThemePref {
  try {
    const v = localStorage.getItem(STORE_THEME_KEY);
    return isThemePref(v) ? v : "system";
  } catch {
    return "system";
  }
}

function apply(pref: ThemePref) {
  const a = themeAttr(pref);
  const el = document.documentElement;
  if (a) el.setAttribute(STORE_THEME_ATTR, a);
  else el.removeAttribute(STORE_THEME_ATTR);
}

/** Shared state: persisted preference, synced across tabs via the storage event. */
function useStorefrontTheme(): [ThemePref, (p: ThemePref) => void, boolean] {
  const [pref, setPref] = useState<ThemePref>("system");
  const [ready, setReady] = useState(false);
  useEffect(() => {
    // Read the persisted preference after mount so server and first client render agree (no SSR mismatch).
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setPref(readPref());
    setReady(true);
    const onStorage = (e: StorageEvent) => {
      if (e.key !== STORE_THEME_KEY && e.key !== null) return;
      const p = readPref();
      setPref(p);
      apply(p);
    };
    window.addEventListener("storage", onStorage);
    return () => window.removeEventListener("storage", onStorage);
  }, []);
  const set = useCallback((p: ThemePref) => {
    setPref(p);
    apply(p);
    try {
      if (p === "system") localStorage.removeItem(STORE_THEME_KEY);
      else localStorage.setItem(STORE_THEME_KEY, p);
    } catch {
      /* storage blocked: theme still applies for this page view */
    }
  }, []);
  return [pref, set, ready];
}

const LABEL: Record<ThemePref, string> = { system: "System", light: "Light", dark: "Dark" };
const ORDER: ThemePref[] = ["system", "light", "dark"];

function Glyph({ pref, className }: { pref: ThemePref; className?: string }) {
  // One icon per state: a monitor for "system", a sun for "light", a moon for "dark".
  const path =
    pref === "light"
      ? "M12 16a4 4 0 1 0 0-8 4 4 0 0 0 0 8Zm0-13v2m0 14v2M3 12h2m14 0h2M5.6 5.6 7 7m10 10 1.4 1.4M5.6 18.4 7 17M17 7l1.4-1.4"
      : pref === "dark"
        ? "M20 14.5A8 8 0 0 1 9.5 4 8 8 0 1 0 20 14.5Z"
        : "M4 5h16v11H4V5Zm5 15h6m-3-4v4";
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.8} strokeLinecap="round" strokeLinejoin="round" className={className} aria-hidden="true">
      <path d={path} />
    </svg>
  );
}

/**
 * Compact icon-cycle toggle for the storefront header (desktop + mobile drawer): cycles
 * System -> Light -> Dark -> System. Fixed size up front so there is no layout shift while the
 * persisted preference loads (it defaults to "system" render, then syncs after mount).
 */
export function StorefrontThemeToggle({ className = "inline-flex" }: { className?: string }) {
  const [pref, set, ready] = useStorefrontTheme();
  const next = ORDER[(ORDER.indexOf(pref) + 1) % ORDER.length];
  return (
    <button
      type="button"
      onClick={() => set(next)}
      aria-pressed={ready && pref !== "system"}
      aria-label={`Theme: ${LABEL[pref]}. Switch to ${LABEL[next]}`}
      title={`Theme: ${LABEL[pref]} (click for ${LABEL[next]})`}
      className={`${className} h-10 w-10 shrink-0 items-center justify-center rounded-md hover:bg-black/5`}
    >
      <Glyph pref={pref} className="h-5 w-5" />
    </button>
  );
}
