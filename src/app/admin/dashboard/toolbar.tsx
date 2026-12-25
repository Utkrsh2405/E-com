"use client";

import { useRouter } from "next/navigation";
import { useEffect, useState, useTransition } from "react";
import { Button, ButtonLink, Input, Select, cn } from "@/components/ui";

export interface ToolbarProps {
  tab: string;
  preset: string;
  from: string;
  to: string;
  compare: string;
  granularity: string;
  /** Granularity actually used after auto/coarsening. */
  effectiveGranularity: string;
  generatedAt: string;
  /** Live tab streams by itself; hide refresh controls there. */
  live: boolean;
}

const PRESETS: [string, string][] = [
  ["today", "Today"],
  ["yesterday", "Yesterday"],
  ["7d", "Last 7 days"],
  ["30d", "Last 30 days"],
  ["90d", "Last 90 days"],
  ["mtd", "This month"],
  ["lastmonth", "Last month"],
  ["custom", "Custom range"],
];

const REFRESH_KEY = "admin.dashboard.autorefresh";
const DAY = 86_400_000;

function readRefresh(): number {
  try {
    const v = Number(window.localStorage.getItem(REFRESH_KEY));
    return v === 30 || v === 60 ? v : 0;
  } catch {
    return 0;
  }
}

export function DashboardToolbar(p: ToolbarProps) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const [custom, setCustom] = useState(p.preset === "custom");
  const [from, setFrom] = useState(p.from);
  const [to, setTo] = useState(p.to);
  const [interval, setIntervalSec] = useState(0);
  const [error, setError] = useState<string | null>(null);

  // Read the remembered preference after mount (localStorage is unavailable during SSR).
  useEffect(() => {
    const t = window.setTimeout(() => setIntervalSec(readRefresh()), 0);
    return () => window.clearTimeout(t);
  }, []);

  useEffect(() => {
    if (!interval || p.live) return;
    const id = window.setInterval(() => {
      if (document.visibilityState === "visible") start(() => router.refresh());
    }, interval * 1000);
    return () => window.clearInterval(id);
  }, [interval, p.live, router]);

  const go = (next: Partial<Record<"range" | "from" | "to" | "compare" | "granularity", string>>) => {
    const q = new URLSearchParams();
    q.set("tab", p.tab);
    const range = next.range ?? p.preset;
    q.set("range", range);
    if (range === "custom") {
      q.set("from", next.from ?? p.from);
      q.set("to", next.to ?? p.to);
    }
    const compare = next.compare ?? p.compare;
    if (compare !== "none") q.set("compare", compare);
    const g = next.granularity ?? p.granularity;
    if (g !== "auto") q.set("granularity", g);
    start(() => router.replace(`/admin/dashboard?${q.toString()}`, { scroll: false }));
  };

  const applyCustom = () => {
    const a = Date.parse(`${from}T00:00:00Z`);
    const b = Date.parse(`${to}T00:00:00Z`);
    if (!Number.isFinite(a) || !Number.isFinite(b)) return setError("Pick both dates.");
    if (b < a) return setError("End date is before the start date.");
    if ((b - a) / DAY + 1 > 400) return setError("Ranges are limited to 400 days.");
    setError(null);
    go({ range: "custom", from, to });
  };

  const time = new Date(p.generatedAt).toLocaleTimeString("en-IN", { timeZone: "Asia/Kolkata", hour: "2-digit", minute: "2-digit", second: "2-digit" });

  return (
    <div className="mb-5 space-y-2 rounded-xl border border-border bg-surface p-4 shadow-card" role="search" aria-label="Dashboard filters">
      <div className="flex flex-wrap items-end gap-3">
        <label className="grid gap-1 text-[13px] text-muted">
          Date range
          <Select
            value={custom ? "custom" : p.preset}
            onChange={(e) => {
              if (e.target.value === "custom") setCustom(true);
              else go({ range: e.target.value });
            }}
            className="w-40"
          >
            {PRESETS.map(([v, l]) => <option key={v} value={v}>{l}</option>)}
          </Select>
        </label>

        {custom && (
          <div className="flex flex-wrap items-end gap-2">
            <label className="grid gap-1 text-[13px] text-muted">
              From
              <Input type="date" value={from} max={to || undefined} onChange={(e) => setFrom(e.target.value)} className="w-40" />
            </label>
            <label className="grid gap-1 text-[13px] text-muted">
              To
              <Input type="date" value={to} min={from || undefined} onChange={(e) => setTo(e.target.value)} className="w-40" />
            </label>
            <Button size="md" variant="primary" onClick={applyCustom}>Apply</Button>
          </div>
        )}

        <label className="grid gap-1 text-[13px] text-muted">
          Compare to
          <Select value={p.compare} onChange={(e) => go({ compare: e.target.value })} className="w-44" disabled={p.live}>
            <option value="none">No comparison</option>
            <option value="previous">Previous period</option>
            <option value="year">Same period last year</option>
          </Select>
        </label>

        <label className="grid gap-1 text-[13px] text-muted">
          Group by
          <Select value={p.granularity} onChange={(e) => go({ granularity: e.target.value })} className="w-32" disabled={p.live}>
            <option value="auto">Auto ({p.effectiveGranularity})</option>
            <option value="hour">Hourly</option>
            <option value="day">Daily</option>
            <option value="week">Weekly</option>
            <option value="month">Monthly</option>
          </Select>
        </label>

        {!p.live && (
          <label className="grid gap-1 text-[13px] text-muted">
            Auto-refresh
            <Select
              value={String(interval)}
              onChange={(e) => {
                const v = Number(e.target.value);
                setIntervalSec(v);
                try {
                  window.localStorage.setItem(REFRESH_KEY, String(v));
                } catch {
                  /* preference simply is not remembered */
                }
              }}
              className="w-28"
            >
              <option value="0">Off</option>
              <option value="30">Every 30s</option>
              <option value="60">Every 60s</option>
            </Select>
          </label>
        )}

        <div className="ml-auto flex items-center gap-2">
          {!p.live && (
            <Button variant="secondary" loading={pending} onClick={() => start(() => router.refresh())}>
              Refresh
            </Button>
          )}
          <ButtonLink href="/admin/reports" variant="secondary" className={cn("whitespace-nowrap")}>
            Build custom report
          </ButtonLink>
        </div>
      </div>
      {error && <p role="alert" className="text-[13px] text-danger">{error}</p>}
      <p className="text-[13px] text-muted" aria-live="polite">
        {p.from === p.to ? p.from : `${p.from} to ${p.to}`} &middot; Asia/Kolkata &middot; updated {time}
        {interval > 0 && !p.live ? ` · refreshing every ${interval}s` : ""}
      </p>
    </div>
  );
}
