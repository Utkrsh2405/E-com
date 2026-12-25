"use client";

import { useState, useTransition } from "react";
import { lookupReturnableOrder, submitReturnRequest, type PortalOrder } from "@/lib/returns/portal-actions";
import { REASON_LABELS, RETURN_REASONS, type ReturnReason } from "@/lib/returns/eligibility";

const input = "w-full rounded-lg border border-border-strong bg-surface px-3 py-2 text-sm focus-visible:outline-2 focus-visible:outline-ring";
const btn = "rounded-lg bg-accent px-4 py-2 text-sm font-medium text-accent-foreground disabled:opacity-50";

const WHY: Record<string, string> = {
  status: "This order is not eligible for returns yet (it must be paid and not cancelled).",
  window: "The return window for this order has closed.",
  nothing_left: "Every item on this order is already part of a return request.",
};

export function ReturnPortal() {
  const [number, setNumber] = useState("");
  const [email, setEmail] = useState("");
  const [order, setOrder] = useState<PortalOrder | null>(null);
  const [qty, setQty] = useState<Record<string, number>>({});
  const [reason, setReason] = useState<ReturnReason>("changed_mind");
  const [comment, setComment] = useState("");
  const [error, setError] = useState("");
  const [done, setDone] = useState(false);
  const [pending, start] = useTransition();

  const lookup = (e: React.FormEvent) => {
    e.preventDefault();
    setError("");
    start(async () => {
      const r = await lookupReturnableOrder({ number, email });
      if (r.ok) { setOrder(r.order); setQty({}); } else setError(r.error);
    });
  };

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!order) return;
    setError("");
    const items = Object.entries(qty).filter(([, q]) => q > 0).map(([orderItemId, quantity]) => ({ orderItemId, quantity }));
    start(async () => {
      const r = await submitReturnRequest({ number, email, reason, comment: comment.trim() || undefined, items });
      if (r.ok) setDone(true); else setError(r.error);
    });
  };

  if (done) {
    return (
      <div role="status" className="rounded-xl border border-success/30 bg-success-soft p-5 text-sm text-success">
        <p className="font-medium">Return request received.</p>
        <p className="mt-1">We emailed you a confirmation. Our team will review your request and get back to you soon.</p>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {!order && (
        <form onSubmit={lookup} className="space-y-4 rounded-xl border border-border p-5">
          <p className="text-sm text-muted">Enter your order number and the email address used at checkout.</p>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <label className="block text-sm font-medium">Order number
              <input className={`${input} mt-1`} value={number} onChange={(e) => setNumber(e.target.value)} inputMode="numeric" placeholder="1042" required maxLength={12} autoComplete="off" />
            </label>
            <label className="block text-sm font-medium">Email
              <input className={`${input} mt-1`} type="email" value={email} onChange={(e) => setEmail(e.target.value)} required maxLength={254} autoComplete="email" />
            </label>
          </div>
          <button className={btn} disabled={pending}>{pending ? "Checking..." : "Find my order"}</button>
        </form>
      )}

      {order && (
        <form onSubmit={submit} className="space-y-5 rounded-xl border border-border p-5">
          <div className="flex items-center justify-between gap-3">
            <h2 className="text-lg font-semibold">Order #{order.number}</h2>
            <button type="button" className="text-sm text-muted underline" onClick={() => { setOrder(null); setError(""); }}>Use a different order</button>
          </div>
          {order.existing.length > 0 && (
            <p className="text-sm text-muted">Existing requests: {order.existing.map((x) => `${x.status.toLowerCase()} (${x.createdAt.slice(0, 10)})`).join(", ")}</p>
          )}
          {!order.eligibility.ok ? (
            <p role="alert" className="rounded-lg bg-warning-soft p-3 text-sm text-warning">{WHY[order.eligibility.reason]}{order.eligibility.reason === "window" && ` Returns are accepted within ${order.windowDays} days.`}</p>
          ) : (
            <>
              <p className="text-sm text-muted">{order.eligibility.daysLeft} day{order.eligibility.daysLeft === 1 ? "" : "s"} left to request a return.</p>
              <fieldset className="space-y-3">
                <legend className="mb-1 text-sm font-medium">Which items are you returning?</legend>
                {order.items.map((i) => (
                  <div key={i.orderItemId} className="flex items-center justify-between gap-3 rounded-lg border border-border p-3 text-sm">
                    <div className="min-w-0"><p className="font-medium">{i.title}</p><p className="text-xs text-muted">{i.sku} · {i.unit} each</p></div>
                    {i.remaining > 0 ? (
                      <label className="flex shrink-0 items-center gap-2">Qty
                        <input className="w-20 rounded-lg border border-border-strong px-2 py-1" type="number" min={0} max={i.remaining} value={qty[i.orderItemId] ?? 0}
                          onChange={(e) => setQty({ ...qty, [i.orderItemId]: Math.max(0, Math.min(i.remaining, Math.floor(Number(e.target.value)) || 0)) })} aria-label={`Quantity of ${i.title} to return (max ${i.remaining})`} />
                        <span className="text-muted">of {i.remaining}</span>
                      </label>
                    ) : <span className="text-xs text-muted">Already requested</span>}
                  </div>
                ))}
              </fieldset>
              <label className="block text-sm font-medium">Reason
                <select className={`${input} mt-1`} value={reason} onChange={(e) => setReason(e.target.value as ReturnReason)}>
                  {RETURN_REASONS.map((r) => <option key={r} value={r}>{REASON_LABELS[r]}</option>)}
                </select>
              </label>
              <label className="block text-sm font-medium">Details (optional)
                <textarea className={`${input} mt-1`} rows={3} maxLength={500} value={comment} onChange={(e) => setComment(e.target.value)} />
              </label>
              <button className={btn} disabled={pending || Object.values(qty).every((q) => !q)}>{pending ? "Submitting..." : "Submit return request"}</button>
            </>
          )}
        </form>
      )}
      {error && <p role="alert" className="rounded-lg bg-danger-soft p-3 text-sm text-danger">{error}</p>}
    </div>
  );
}
