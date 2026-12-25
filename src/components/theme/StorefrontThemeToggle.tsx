"use client";

import { useCallback, useEffect, useState, useSyncExternalStore } from "react";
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
  el.removeAttribute("data-theme");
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
    apply(readPref()); // soft navigation from the admin skips the inline script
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

const DARK_QUERY = "(prefers-color-scheme: dark)";

function subscribeSystem(cb: () => void) {
  const m = window.matchMedia(DARK_QUERY);
  m.addEventListener("change", cb);
  return () => m.removeEventListener("change", cb);
}

const SUN = "M12 16a4 4 0 1 0 0-8 4 4 0 0 0 0 8Zm0-13v2m0 14v2M3 12h2m14 0h2M5.6 5.6 7 7m10 10 1.4 1.4M5.6 18.4 7 17M17 7l1.4-1.4";
const MOON = "M20 14.5A8 8 0 0 1 9.5 4 8 8 0 1 0 20 14.5Z";

/**
 * Light/dark switch for the storefront header. Until the visitor picks one, the store follows the device setting.
 * Shows the mode you would switch TO (moon while light, sun while dark).
 */
export function StorefrontThemeToggle({ className = "inline-flex" }: { className?: string }) {
  const [pref, set, ready] = useStorefrontTheme();
  const systemDark = useSyncExternalStore(subscribeSystem, () => window.matchMedia(DARK_QUERY).matches, () => false);
  const dark = ready && (pref === "dark" || (pref === "system" && systemDark));
  const label = dark ? "Switch to light mode" : "Switch to dark mode";
  return (
    <button
      type="button"
      onClick={() => set(dark ? "light" : "dark")}
      aria-label={label}
      title={label}
      className={`${className} h-10 w-10 shrink-0 items-center justify-center rounded-lg transition-colors hover:bg-current/8`}
    >
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.8} strokeLinecap="round" strokeLinejoin="round" className="h-5 w-5" aria-hidden="true">
        <path d={dark ? SUN : MOON} />
      </svg>
    </button>
  );
}
