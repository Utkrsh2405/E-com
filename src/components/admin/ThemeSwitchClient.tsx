"use client";

import { useCallback, useEffect, useState } from "react";
import { cn } from "@/components/ui";
import { THEME_KEY, isThemePref, themeAttr, type ThemePref } from "./theme";

function readPref(): ThemePref {
  try {
    const v = localStorage.getItem(THEME_KEY);
    return isThemePref(v) ? v : "system";
  } catch {
    return "system";
  }
}

function apply(pref: ThemePref) {
  const a = themeAttr(pref);
  const el = document.documentElement;
  el.removeAttribute("data-store-theme");
  if (a) el.setAttribute("data-theme", a);
  else el.removeAttribute("data-theme");
}

/** Shared state: persisted preference, synced across tabs via the storage event. */
function useTheme(): [ThemePref, (p: ThemePref) => void, boolean] {
  const [pref, setPref] = useState<ThemePref>("system");
  const [ready, setReady] = useState(false);
  useEffect(() => {
    // Read the persisted preference after mount so server and first client render agree.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setPref(readPref());
    apply(readPref()); // soft navigation from the storefront skips the inline script
    setReady(true);
    const onStorage = (e: StorageEvent) => {
      if (e.key !== THEME_KEY && e.key !== null) return;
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
      if (p === "system") localStorage.removeItem(THEME_KEY);
      else localStorage.setItem(THEME_KEY, p);
    } catch {
      /* storage blocked: theme still applies for this page view */
    }
  }, []);
  return [pref, set, ready];
}

const OPTIONS: { value: ThemePref; label: string; path: string }[] = [
  { value: "system", label: "System", path: "M4 5h16v11H4V5Zm5 15h6m-3-4v4" },
  { value: "light", label: "Light", path: "M12 16a4 4 0 1 0 0-8 4 4 0 0 0 0 8Zm0-13v2m0 14v2M3 12h2m14 0h2M5.6 5.6 7 7m10 10 1.4 1.4M5.6 18.4 7 17M17 7l1.4-1.4" },
  { value: "dark", label: "Dark", path: "M20 14.5A8 8 0 0 1 9.5 4 8 8 0 1 0 20 14.5Z" },
];

function Glyph({ path, className }: { path: string; className?: string }) {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.8} strokeLinecap="round" strokeLinejoin="round" className={className} aria-hidden="true">
      <path d={path} />
    </svg>
  );
}

/** 3-way segmented control (System / Light / Dark) for the profile page. */
export function ThemeSwitchControl({ className }: { className?: string }) {
  const [pref, set, ready] = useTheme();
  return (
    <div role="radiogroup" aria-label="Theme" className={cn("inline-flex rounded-lg border border-border bg-surface-muted p-0.5", className)}>
      {OPTIONS.map((o) => {
        const active = ready && pref === o.value;
        return (
          <button
            key={o.value}
            type="button"
            role="radio"
            aria-checked={active}
            onClick={() => set(o.value)}
            onKeyDown={(e) => {
              if (e.key !== "ArrowRight" && e.key !== "ArrowLeft") return;
              e.preventDefault();
              const i = OPTIONS.findIndex((x) => x.value === pref);
              const n = OPTIONS[(i + (e.key === "ArrowRight" ? 1 : OPTIONS.length - 1)) % OPTIONS.length];
              set(n.value);
              (e.currentTarget.parentElement?.querySelector(`[data-v="${n.value}"]`) as HTMLElement | null)?.focus();
            }}
            data-v={o.value}
            tabIndex={active || (!ready && o.value === "system") ? 0 : -1}
            className={cn(
              "inline-flex h-8 items-center gap-1.5 rounded-md px-3 text-[13px] font-medium transition-colors",
              active ? "bg-surface text-text shadow-card" : "text-muted hover:text-text",
            )}
          >
            <Glyph path={o.path} className="h-4 w-4" />
            {o.label}
          </button>
        );
      })}
    </div>
  );
}

/** Compact top-bar button: cycles System -> Light -> Dark. */
export function ThemeToggleButtonControl({ className }: { className?: string }) {
  const [pref, set] = useTheme();
  const order: ThemePref[] = ["system", "light", "dark"];
  const next = order[(order.indexOf(pref) + 1) % order.length];
  const cur = OPTIONS.find((o) => o.value === pref)!;
  return (
    <button
      type="button"
      onClick={() => set(next)}
      title={`Theme: ${cur.label} (click for ${next})`}
      aria-label={`Theme: ${cur.label}. Switch to ${next}`}
      className={cn("flex h-9 w-9 items-center justify-center rounded-lg text-text hover:bg-surface-muted", className)}
    >
      <Glyph path={cur.path} className="h-5 w-5" />
    </button>
  );
}
