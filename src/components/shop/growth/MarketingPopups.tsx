"use client";

import { useActionState, useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { subscribeNewsletter } from "@/lib/marketing/actions";
import { fillTemplate, freeShippingProgress } from "@/lib/marketing/format";
import type { MarketingConfig } from "@/lib/marketing/config";

// Storefront marketing surfaces. All copy is admin-authored plain text rendered through React (escaped).
// localStorage is wrapped in try/catch (private mode / blocked storage) and every surface works without it.
// The bars reserve their height up-front and the popup is a fixed overlay, so nothing shifts the layout.

const DAY = 86_400_000;
const store = {
  get: (k: string) => { try { return window.localStorage.getItem(k); } catch { return null; } },
  set: (k: string, v: string) => { try { window.localStorage.setItem(k, v); } catch { /* ignore */ } },
};
const money = (minor: number, currency: string) => {
  try {
    const f = new Intl.NumberFormat(undefined, { style: "currency", currency });
    return f.format(minor / 10 ** (f.resolvedOptions().maximumFractionDigits ?? 2));
  } catch {
    return `${(minor / 100).toFixed(2)} ${currency}`;
  }
};
const NO_SHOW = /^\/(checkout|admin|login|account|unsubscribe)(\/|$)/;

export default function MarketingPopups({ config }: { config: MarketingConfig }) {
  const path = usePathname() ?? "/";
  return (
    <>
      {config.reminderBar.enabled && !NO_SHOW.test(path) && <ReminderBar cfg={config.reminderBar} />}
      {config.freeShippingBar.enabled && !NO_SHOW.test(path) && <ShippingBar cfg={config.freeShippingBar} />}
      {config.popup.enabled && !NO_SHOW.test(path) && (!config.popup.homeOnly || path === "/") && <EmailPopup cfg={config.popup} />}
    </>
  );
}

function ReminderBar({ cfg }: { cfg: MarketingConfig["reminderBar"] }) {
  const key = `mp:reminder:${cfg.code}:${cfg.text.length}`;
  const [hidden, setHidden] = useState(false);
  useEffect(() => {
    const t = window.setTimeout(() => { if (cfg.dismissible && store.get(key)) setHidden(true); }, 0);
    return () => window.clearTimeout(t);
  }, [cfg.dismissible, key]);
  if (hidden) return null;
  const text = fillTemplate(cfg.text, { code: cfg.code });
  const inner = <span className="font-medium">{text}</span>;
  const internal = cfg.href.startsWith("/");
  return (
    <div role="region" aria-label="Promotion" className="relative flex min-h-9 items-center justify-center bg-accent px-10 py-2 text-center text-[13px] text-accent-foreground">
      {cfg.href ? (
        internal ? <Link href={cfg.href} className="underline-offset-2 hover:underline">{inner}</Link>
        : <a href={cfg.href} rel="noopener noreferrer" className="underline-offset-2 hover:underline">{inner}</a>
      ) : inner}
      {cfg.dismissible && (
        <button type="button" aria-label="Dismiss announcement" className="absolute right-2 top-1/2 -translate-y-1/2 rounded p-1.5 leading-none hover:bg-current/8" onClick={() => { store.set(key, "1"); setHidden(true); }}>
          <span aria-hidden="true">x</span>
        </button>
      )}
    </div>
  );
}

function ShippingBar({ cfg }: { cfg: MarketingConfig["freeShippingBar"] }) {
  const [state, setState] = useState<{ subtotal: number; currency: string; count: number } | null>(null);
  const load = useCallback(async () => {
    try {
      const r = await fetch("/api/cart", { cache: "no-store", credentials: "same-origin" });
      if (!r.ok) return;
      const j = (await r.json()) as { subtotalPaise?: number; currency?: string; itemCount?: number };
      if (typeof j.subtotalPaise === "number" && typeof j.currency === "string") setState({ subtotal: j.subtotalPaise, currency: j.currency, count: Number(j.itemCount) || 0 });
    } catch { /* keep the default message */ }
  }, []);
  useEffect(() => {
    const t = window.setTimeout(() => void load(), 0);
    const on = () => void load();
    window.addEventListener("cart:changed", on);
    return () => { window.clearTimeout(t); window.removeEventListener("cart:changed", on); };
  }, [load]);

  const sameCurrency = !state || state.currency === cfg.currency;
  if (!sameCurrency) return <div className="min-h-9" aria-hidden="true" />; // keep reserved height
  const threshold = money(cfg.thresholdPaise, cfg.currency);
  const p = state && state.count > 0 ? freeShippingProgress(state.subtotal, cfg.thresholdPaise) : null;
  const text = !p
    ? fillTemplate(cfg.emptyText, { threshold, amount: threshold })
    : p.unlocked ? cfg.doneText : fillTemplate(cfg.progressText, { amount: money(p.remaining, cfg.currency), threshold });
  return (
    <div role="status" aria-live="polite" className="min-h-9 border-b border-border bg-surface-muted px-4 py-1.5 text-center text-[13px] text-text">
      <span>{text}</span>
      {p && (
        <div className="mx-auto mt-1 h-1 max-w-xs overflow-hidden rounded-full bg-border" aria-hidden="true">
          <div className="h-full rounded-full bg-accent transition-[width] duration-300" style={{ width: `${p.pct}%` }} />
        </div>
      )}
    </div>
  );
}

function EmailPopup({ cfg }: { cfg: MarketingConfig["popup"] }) {
  const [open, setOpen] = useState(false);
  const [state, action, pending] = useActionState(subscribeNewsletter, undefined);
  const shown = useRef(false);
  const opener = useRef<Element | null>(null);
  const boxRef = useRef<HTMLDivElement>(null);
  const FREQ_KEY = "mp:popup:seen";

  const show = useCallback(() => {
    if (shown.current) return;
    shown.current = true;
    opener.current = document.activeElement;
    store.set(FREQ_KEY, String(Date.now()));
    setOpen(true);
  }, []);

  useEffect(() => {
    const last = Number(store.get(FREQ_KEY) ?? 0);
    if (last && Date.now() - last < cfg.frequencyDays * DAY) return;
    const touch = window.matchMedia?.("(pointer: coarse)").matches ?? false;
    if (touch && !cfg.showOnMobile) return;
    const cleanups: (() => void)[] = [];
    if (cfg.trigger !== "exit") {
      const t = window.setTimeout(show, cfg.delaySec * 1000);
      cleanups.push(() => window.clearTimeout(t));
    }
    if (cfg.trigger !== "timed") {
      if (!touch) {
        const onLeave = (e: MouseEvent) => { if (e.clientY <= 0 && !e.relatedTarget) show(); };
        document.addEventListener("mouseout", onLeave);
        cleanups.push(() => document.removeEventListener("mouseout", onLeave));
      } else {
        // Mobile "exit intent": a fast upward scroll after reading a good part of the page.
        let lastY = window.scrollY, lastT = Date.now(), maxY = 0;
        const onScroll = () => {
          const y = window.scrollY, t = Date.now();
          maxY = Math.max(maxY, y);
          if (maxY > window.innerHeight * 0.5 && lastY - y > 0 && (lastY - y) / Math.max(1, t - lastT) > 1.5) show();
          lastY = y; lastT = t;
        };
        window.addEventListener("scroll", onScroll, { passive: true });
        cleanups.push(() => window.removeEventListener("scroll", onScroll));
      }
    }
    return () => cleanups.forEach((c) => c());
  }, [cfg.trigger, cfg.delaySec, cfg.frequencyDays, cfg.showOnMobile, show]);

  const close = useCallback(() => {
    setOpen(false);
    (opener.current as HTMLElement | null)?.focus?.();
  }, []);

  useEffect(() => {
    if (!open) return;
    boxRef.current?.querySelector<HTMLElement>("input[name=email]")?.focus();
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") return close();
      if (e.key !== "Tab" || !boxRef.current) return;
      const f = [...boxRef.current.querySelectorAll<HTMLElement>("a[href],button:not([disabled]),input:not([type=hidden]):not([tabindex='-1'])")];
      if (f.length === 0) return;
      const first = f[0], last = f[f.length - 1];
      if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus(); }
      else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [open, close]);

  if (!open) return null;
  return (
    <div className="fixed inset-0 z-[100] flex items-center justify-center bg-black/50 p-4" onMouseDown={(e) => e.target === e.currentTarget && close()}>
      <div ref={boxRef} role="dialog" aria-modal="true" aria-labelledby="mp-title" className="relative w-full max-w-md rounded-2xl bg-surface p-6 text-text shadow-2xl">
        <button type="button" onClick={close} aria-label="Close" className="absolute right-3 top-3 rounded-full p-2 leading-none text-muted hover:bg-surface-muted"><span aria-hidden="true">x</span></button>
        <h2 id="mp-title" className="pr-8 text-xl font-semibold">{cfg.title}</h2>
        {state?.ok ? (
          <div role="status" className="mt-3 space-y-3">
            <p className="text-sm text-muted">{cfg.successMessage}</p>
            {cfg.incentiveCode && (
              <p className="rounded-lg border border-dashed border-border-strong p-3 text-center text-sm">Your code: <strong className="font-mono text-base">{cfg.incentiveCode}</strong></p>
            )}
            <button type="button" onClick={close} className="h-10 w-full rounded-lg bg-accent text-sm font-medium text-accent-foreground hover:bg-accent-hover">Continue shopping</button>
          </div>
        ) : (
          <form action={action} className="mt-3 space-y-3">
            <p className="text-sm text-muted">{cfg.body}</p>
            <label htmlFor="mp-email" className="sr-only">Email address</label>
            <input id="mp-email" name="email" type="email" required autoComplete="email" placeholder="you@example.com" maxLength={254} className="h-11 w-full rounded-lg border border-border-strong bg-surface px-3 text-sm" aria-invalid={state?.error ? true : undefined} />
            {/* Honeypot: hidden from people and assistive tech; bots tend to fill it. */}
            <input name="website" tabIndex={-1} autoComplete="off" aria-hidden="true" className="absolute -left-[9999px] h-0 w-0 opacity-0" />
            {state?.error && <p role="alert" className="text-sm text-danger">{state.error}</p>}
            <button type="submit" disabled={pending} className="h-11 w-full rounded-lg bg-accent text-sm font-medium text-accent-foreground hover:bg-accent-hover disabled:opacity-60">{pending ? "Subscribing..." : cfg.buttonLabel}</button>
            <p className="text-center text-xs text-muted">You can unsubscribe at any time.</p>
          </form>
        )}
      </div>
    </div>
  );
}
