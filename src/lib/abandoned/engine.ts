import { z } from "zod";
import { db } from "@/lib/db";
import { Prisma } from "@/generated/prisma/client";
import { sendMail } from "@/lib/mail";
import { limitBy } from "@/lib/rate-limit";
import { getStoreProfile } from "@/lib/store-profile";
import { generateCode } from "@/lib/discounts/code";
import { getAbandonedConfig, scheduleOf, type AbandonedConfig } from "./config";
import { buildRecoveryEmail, type RecoveryVars, type RenderedMail } from "./template";
import { DAY, EXPIRE_AFTER_MS, HOUR, RECOVERY_WINDOW_MS, claimWhere, decideManual, decideNext, releaseWhere } from "./schedule";
import { isEmail, normalizeEmail, signUnsubscribeToken } from "./unsubscribe-token";

export type CheckoutRow = {
  id: string;
  email: string;
  items: Prisma.JsonValue;
  totalPaise: number;
  currency: string;
  recoveryToken: string;
  emailsSent: number;
  lastEmailAt: Date | null;
  lastActivityAt: Date;
  status: string;
};

export const CHECKOUT_SELECT = {
  id: true, email: true, items: true, totalPaise: true, currency: true, recoveryToken: true,
  emailsSent: true, lastEmailAt: true, lastActivityAt: true, status: true,
} as const;

export type SendResult = { outcome: "sent" | "skipped" | "failed"; reason?: string };

export const siteUrl = () => (process.env.NEXT_PUBLIC_SITE_URL || "http://localhost:3000").replace(/\/+$/, "");
export const unsubscribeSecret = () => process.env.UNSUBSCRIBE_SECRET || process.env.AUTH_SECRET || "";

const itemsSchema = z.array(z.object({ variantId: z.string().min(1).max(64), quantity: z.number().int().min(1).max(999) })).max(100);

export function formatMinor(minor: number, currency: string): string {
  try {
    const f = new Intl.NumberFormat("en", { style: "currency", currency });
    const digits = f.resolvedOptions().maximumFractionDigits ?? 2;
    return f.format(minor / 10 ** digits);
  } catch {
    return `${(minor / 100).toFixed(2)} ${currency}`;
  }
}

export async function resolveItems(items: Prisma.JsonValue): Promise<{ variantId: string; title: string; qty: number }[]> {
  const p = itemsSchema.safeParse(items);
  if (!p.success || p.data.length === 0) return [];
  const rows = await db.productVariant.findMany({
    where: { id: { in: p.data.map((i) => i.variantId) } },
    select: { id: true, title: true, product: { select: { title: true } } },
  });
  const byId = new Map(rows.map((r) => [r.id, r]));
  return p.data.flatMap((i) => {
    const v = byId.get(i.variantId);
    if (!v) return [];
    return [{ variantId: i.variantId, title: v.title ? `${v.product.title} - ${v.title}` : v.product.title, qty: i.quantity }];
  });
}

async function ensureIncentive(row: CheckoutRow, cfg: AbandonedConfig, now: Date) {
  const batchId = `abandoned:${row.id}`;
  const email = normalizeEmail(row.email);
  const found = await db.discount.findFirst({ where: { batchId }, select: { code: true, endsAt: true, usedCount: true } });
  if (found?.code && found.endsAt && found.endsAt > now && found.usedCount === 0) {
    return { code: found.code, endsAt: found.endsAt };
  }
  if (found) return null; // already issued once (used or expired): never mint a second code for the same checkout
  const endsAt = new Date(now.getTime() + cfg.incentiveValidDays * DAY);
  for (let attempt = 0; attempt < 4; attempt++) {
    const code = generateCode({ prefix: "BACK-", length: 8, safe: true });
    try {
      await db.discount.create({
        data: {
          title: `Cart recovery ${row.id.slice(-6)}`,
          method: "CODE",
          code,
          type: "PERCENTAGE",
          valueBp: cfg.incentivePercent * 100,
          scope: "ALL",
          usageLimit: 1,
          perCustomerLimit: 1,
          customerEmails: [email],
          combinesWithShip: true,
          batchId,
          endsAt,
          isActive: true,
        },
      });
      return { code, endsAt };
    } catch (e) {
      if (e instanceof Prisma.PrismaClientKnownRequestError && e.code === "P2002") continue;
      throw e;
    }
  }
  return null;
}

async function renderMail(vars: RecoveryVars): Promise<RenderedMail> {
  try {
    // eslint-disable-next-line @typescript-eslint/ban-ts-comment
    // @ts-ignore optional module (notifications area); the built-in template is the fallback
    const m = (await import("@/lib/notifications/render")) as unknown as {
      renderTemplate?: (id: string, v: Record<string, unknown>) => Promise<RenderedMail>;
    };
    if (typeof m.renderTemplate === "function") {
      const r = await m.renderTemplate("abandoned-checkout", { ...vars, items: vars.items.map((i) => `${i.title} x ${i.qty}`).join(", ") });
      if (r && typeof r.subject === "string" && typeof r.html === "string" && typeof r.text === "string") return r;
    }
  } catch {
    /* fall through to built-in */
  }
  return buildRecoveryEmail(vars);
}

/**
 * Send the next recovery email for one checkout. Idempotent across concurrent workers: the row is claimed with a
 * conditional update (emailsSent + lastEmailAt unchanged) BEFORE sending, and released if the send fails.
 */
export async function sendRecoveryFor(
  row: CheckoutRow,
  opts: { manual: boolean; now?: Date; cfg?: AbandonedConfig },
): Promise<SendResult> {
  const now = opts.now ?? new Date();
  const cfg = opts.cfg ?? (await getAbandonedConfig());
  const d = opts.manual ? decideManual(row) : decideNext(row, now, scheduleOf(cfg));
  if (!d.due) return { outcome: "skipped", reason: d.reason };
  const email = normalizeEmail(row.email);
  if (!isEmail(email)) return { outcome: "skipped", reason: "invalid_email" };
  const secret = unsubscribeSecret();
  if (!secret) return { outcome: "skipped", reason: "no_secret" };

  const items = await resolveItems(row.items);
  if (items.length === 0) {
    await db.abandonedCheckout.updateMany({ where: { id: row.id, status: "OPEN" }, data: { status: "EXPIRED" } });
    return { outcome: "skipped", reason: "no_items" };
  }
  if (!opts.manual && !(await limitBy("abandoned:email", email, cfg.perEmailDailyCap, 86_400))) return { outcome: "skipped", reason: "rate_limited" };

  const claim = await db.abandonedCheckout.updateMany({
    where: claimWhere(row),
    data: { emailsSent: { increment: 1 }, lastEmailAt: now },
  });
  if (claim.count !== 1) return { outcome: "skipped", reason: "claimed_elsewhere" };

  try {
    const [profile, incentive] = await Promise.all([
      getStoreProfile(),
      d.step === 2 && cfg.incentiveEnabled ? ensureIncentive(row, cfg, now) : Promise.resolve(null),
    ]);
    const base = siteUrl();
    const mail = await renderMail({
      step: d.step,
      storeName: profile.name,
      items: items.map((i) => ({ title: i.title, qty: i.qty })),
      totalFormatted: formatMinor(row.totalPaise, row.currency),
      recoverUrl: `${base}/checkout/recover/${encodeURIComponent(row.recoveryToken)}`,
      unsubscribeUrl: `${base}/unsubscribe/${signUnsubscribeToken(email, secret)}`,
      discountCode: incentive?.code ?? null,
      discountText: incentive ? `${cfg.incentivePercent}% off` : null,
      discountExpires: incentive ? incentive.endsAt.toISOString().slice(0, 10) : null,
    });
    const r = await sendMail({ to: email, subject: mail.subject, text: mail.text, html: mail.html });
    if (!r.ok) throw new Error(r.error ?? "send_failed");
    return { outcome: "sent" };
  } catch {
    await db.abandonedCheckout.updateMany({
      where: releaseWhere(row.id, row.emailsSent + 1, now),
      data: { emailsSent: row.emailsSent, lastEmailAt: row.lastEmailAt },
    });
    return { outcome: "failed", reason: "send_failed" };
  }
}

export type CronCounts = { scanned: number; sent: number; skipped: number; failed: number; expired: number };

/** Cron entry: send due emails in a bounded batch, then expire stale checkouts. Returns counts only. */
export async function processDueCheckouts(opts: { limit?: number; now?: Date; budgetMs?: number } = {}): Promise<CronCounts> {
  const now = opts.now ?? new Date();
  const limit = Math.min(Math.max(opts.limit ?? 100, 1), 500);
  const started = Date.now();
  const budget = opts.budgetMs ?? 50_000;
  const counts: CronCounts = { scanned: 0, sent: 0, skipped: 0, failed: 0, expired: 0 };
  const cfg = await getAbandonedConfig();

  if (cfg.enabled) {
    const due = await db.abandonedCheckout.findMany({
      where: {
        status: "OPEN",
        emailsSent: { lt: 3 },
        lastActivityAt: { lte: new Date(now.getTime() - HOUR), gt: new Date(now.getTime() - RECOVERY_WINDOW_MS) },
      },
      orderBy: { lastActivityAt: "asc" },
      take: limit,
      select: CHECKOUT_SELECT,
    });
    for (const row of due) {
      if (Date.now() - started > budget) break;
      counts.scanned++;
      const r = await sendRecoveryFor(row, { manual: false, now, cfg }).catch(() => ({ outcome: "failed" as const }));
      counts[r.outcome]++;
    }
  }
  const ex = await db.abandonedCheckout.updateMany({
    where: { status: "OPEN", lastActivityAt: { lt: new Date(now.getTime() - EXPIRE_AFTER_MS) } },
    data: { status: "EXPIRED" },
  });
  counts.expired = ex.count;
  return counts;
}
