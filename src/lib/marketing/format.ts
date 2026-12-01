// PURE helpers shared by the storefront client component and tests (no server imports).

/** Replace {placeholder}s in admin-authored copy. Output is plain text and is only ever rendered via React (escaped). */
export function fillTemplate(tpl: string, vars: Record<string, string>): string {
  return tpl.replace(/\{(\w+)\}/g, (m, k: string) => (k in vars ? vars[k] : m));
}

/** Pure: remaining amount before free shipping, clamped at 0; null when the bar does not apply. */
export function freeShippingProgress(subtotalPaise: number, thresholdPaise: number): { remaining: number; pct: number; unlocked: boolean } | null {
  if (!Number.isFinite(subtotalPaise) || !Number.isFinite(thresholdPaise) || thresholdPaise <= 0) return null;
  const s = Math.max(0, Math.floor(subtotalPaise));
  const remaining = Math.max(0, thresholdPaise - s);
  return { remaining, pct: Math.min(100, Math.floor((s / thresholdPaise) * 100)), unlocked: remaining === 0 && s > 0 };
}
