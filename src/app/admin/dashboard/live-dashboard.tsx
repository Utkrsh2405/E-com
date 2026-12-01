"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { AreaChart } from "@/components/charts/AreaChart";
import { formatInrPaise } from "@/components/charts/format";
import { Badge, Card, CardBody, CardHeader, EmptyState, StatCard } from "@/components/ui";
import type { LiveSnapshot } from "@/lib/analytics/snapshot";
import { cumulative } from "@/lib/reporting/aggregate";
import { hourLabel } from "@/lib/reporting/time";

/** "just now", "3 min ago", "2 h ago". */
export function relativeTime(iso: string | number, now: number): string {
  const s = Math.max(0, Math.round((now - (typeof iso === "number" ? iso : Date.parse(iso))) / 1000));
  if (!Number.isFinite(s)) return "";
  if (s < 10) return "just now";
  if (s < 60) return `${s}s ago`;
  const m = Math.floor(s / 60);
  if (m < 60) return `${m} min ago`;
  const h = Math.floor(m / 60);
  if (h < 24) return `${h} h ago`;
  return `${Math.floor(h / 24)} d ago`;
}

const HOURS = Array.from({ length: 24 }, (_, h) => ({ key: String(h), label: hourLabel(h) }));

export function LiveDashboard({ initial }: { initial: LiveSnapshot }) {
  const [snap, setSnap] = useState<LiveSnapshot>(initial);
  const [mode, setMode] = useState<"live" | "polling">("live");
  const [now, setNow] = useState(() => initial.ts);
  const errors = useRef(0);

  useEffect(() => {
    const id = window.setInterval(() => setNow(Date.now()), 15_000);
    const first = window.setTimeout(() => setNow(Date.now()), 0);
    return () => {
      window.clearInterval(id);
      window.clearTimeout(first);
    };
  }, []);

  useEffect(() => {
    let es: EventSource | null = null;
    let poll: ReturnType<typeof setInterval> | null = null;
    let cancelled = false;

    const startPolling = () => {
      if (poll || cancelled) return;
      setMode("polling");
      const tick = async () => {
        try {
          const r = await fetch("/api/admin/live?snapshot=1", { cache: "no-store" });
          if (r.ok) setSnap((await r.json()) as LiveSnapshot);
        } catch {
          /* retry next tick */
        }
      };
      void tick();
      poll = setInterval(tick, 10_000);
    };

    if (typeof EventSource === "undefined") {
      startPolling();
    } else {
      es = new EventSource("/api/admin/live");
      es.addEventListener("snapshot", (ev) => {
        errors.current = 0;
        setMode("live");
        try {
          setSnap(JSON.parse((ev as MessageEvent<string>).data) as LiveSnapshot);
        } catch {
          /* ignore malformed frame */
        }
      });
      // EventSource auto-reconnects (server closes every ~10 min). Fall back after repeated failures.
      es.onerror = () => {
        if (++errors.current >= 3) {
          es?.close();
          startPolling();
        }
      };
    }
    return () => {
      cancelled = true;
      es?.close();
      if (poll) clearInterval(poll);
    };
  }, []);

  const tvy = snap.todayByHour;
  const charts = useMemo(() => {
    if (!tvy) return null;
    const build = (pick: "revenue" | "orders") => {
      const t = cumulative(tvy.today[pick]).map((v, h) => (h <= tvy.currentHour ? v : null));
      const y = cumulative(tvy.yesterday[pick]);
      return [
        { id: "today", label: "Today", values: t },
        { id: "yesterday", label: "Yesterday", values: y, compare: true },
      ];
    };
    return { revenue: build("revenue"), orders: build("orders") };
  }, [tvy]);

  const cartRate = snap.activeUsers > 0 ? Math.round(Math.min(1, snap.activeCarts / snap.activeUsers) * 100) : null;
  const latest = snap.latestOrders ?? [];

  return (
    <div className="space-y-6">
      <div className="flex items-center" role="status">
        <Badge tone={mode === "live" ? "success" : "neutral"} className="gap-1.5">
          <span aria-hidden="true" className={`h-1.5 w-1.5 rounded-full ${mode === "live" ? "animate-pulse bg-success motion-reduce:animate-none" : "bg-muted"}`} />
          {mode === "live" ? "Live (streaming)" : "Updating every 10s"}
        </Badge>
      </div>

      <div className="grid grid-cols-1 gap-4 min-[480px]:grid-cols-2 lg:grid-cols-4">
        <StatCard label="Sessions now (5 min)" value={String(snap.activeUsers)} />
        <StatCard label="Active carts (30 min)" value={String(snap.activeCarts)} delta={cartRate === null ? undefined : `${cartRate}% of live sessions`} />
        <StatCard label="Revenue today" value={formatInrPaise(snap.revenueTodayPaise)} />
        <StatCard label="Orders today" value={String(snap.ordersToday)} />
      </div>
      <p className="text-[12px] text-muted">
        Sessions and carts are live counters only. Historical sessions and conversion rate are not stored, so none are shown for past periods.
      </p>

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        <Card>
          <CardHeader title="Revenue today vs yesterday" description="Cumulative by hour (IST)." />
          <CardBody>
            {charts ? (
              <AreaChart title="Cumulative revenue by hour, today versus yesterday" categories={HOURS} series={charts.revenue} format="inr" categoryHeader="Hour" />
            ) : (
              <EmptyState title="Hourly data unavailable" description="The database could not be reached." />
            )}
          </CardBody>
        </Card>
        <Card>
          <CardHeader title="Orders today vs yesterday" description="Cumulative by hour (IST)." />
          <CardBody>
            {charts ? (
              <AreaChart title="Cumulative orders by hour, today versus yesterday" categories={HOURS} series={charts.orders} format="int" categoryHeader="Hour" />
            ) : (
              <EmptyState title="Hourly data unavailable" description="The database could not be reached." />
            )}
          </CardBody>
        </Card>
      </div>

      <Card>
        <CardHeader title="Latest orders" description="Newest paid orders first." />
        {latest.length === 0 ? (
          <div className="p-5">
            <EmptyState title="No orders yet" description="New orders will stream in here as they arrive." />
          </div>
        ) : (
          <ul className="divide-y divide-border text-sm" aria-live="polite">
            {latest.map((o) => (
              <li key={o.number} className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1 px-5 py-3">
                <span className="flex items-center gap-2 font-mono text-xs text-text">
                  #{o.number}
                  {now - Date.parse(o.createdAt) < 120_000 && <Badge tone="info">New</Badge>}
                </span>
                <span className="tabular-nums font-medium text-text">{formatInrPaise(o.totalPaise)}</span>
                <span className="text-muted tabular-nums">{relativeTime(o.createdAt, now)}</span>
              </li>
            ))}
          </ul>
        )}
      </Card>
    </div>
  );
}
