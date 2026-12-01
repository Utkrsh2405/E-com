import { nextCounter } from "@/lib/settings/store";
import { slugify } from "./schema";

/**
 * Adapter over src/lib/skugen (owned by the bulk-import area). Falls back to a local implementation when that
 * module is missing or throws, so the editor never breaks. Server-only (imports the DB-backed settings store).
 */
type SkuCtx = { title: string; vendor?: string; options: string[]; seq: number };
type SkugenModule = {
  generateSku?: (rule: unknown, ctx: SkuCtx) => string;
  getIdRules?: () => Promise<unknown> | unknown;
  allocatePid?: () => Promise<string>;
};

async function loadSkugen(): Promise<SkugenModule | null> {
  try {
    // eslint-disable-next-line @typescript-eslint/ban-ts-comment
    // @ts-ignore -- module is provided by another workflow; absence is handled by the fallback
    const mod = (await import("@/lib/skugen")) as SkugenModule;
    return mod;
  } catch {
    return null;
  }
}

const code = (s: string, n: number) => slugify(s).replace(/-/g, "").toUpperCase().slice(0, n);

export function fallbackSku(ctx: SkuCtx): string {
  const parts = [code(ctx.title, 6) || "SKU", ...ctx.options.map((o) => code(o, 4)).filter(Boolean)];
  return `${parts.join("-")}-${String(ctx.seq).padStart(3, "0")}`.slice(0, 64);
}

export async function generateSkuFor(ctx: SkuCtx): Promise<string> {
  const mod = await loadSkugen();
  if (mod?.generateSku) {
    try {
      const rules = mod.getIdRules ? await mod.getIdRules() : undefined;
      const r = rules && typeof rules === "object" && "sku" in rules ? (rules as { sku: unknown }).sku : rules;
      const out = mod.generateSku(r, ctx);
      if (typeof out === "string" && out.trim()) return out.trim().slice(0, 64);
    } catch {
      /* fall through to the local generator */
    }
  }
  return fallbackSku(ctx);
}

export async function allocatePidSafe(): Promise<string> {
  const mod = await loadSkugen();
  if (mod?.allocatePid) {
    try {
      const pid = await mod.allocatePid();
      if (typeof pid === "string" && pid.trim()) return pid.trim().slice(0, 40);
    } catch {
      /* fall through */
    }
  }
  const n = await nextCounter("pid");
  return `PID-${String(n).padStart(6, "0")}`;
}
