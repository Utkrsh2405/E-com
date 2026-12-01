"use server";

import { randomUUID } from "node:crypto";
import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { db } from "@/lib/db";
import { Prisma } from "@/generated/prisma/client";
import { audit, requirePermission } from "@/lib/guard";
import { limitBy } from "@/lib/rate-limit";
import { CODE_RE, generateUniqueCodes, normalizeCode } from "./code";
import { parseDiscountValues, type DiscountData } from "./schema";

export type DiscountFormState = { error?: string; fieldErrors?: Record<string, string> } | undefined;

const idSchema = z.string().regex(/^[A-Za-z0-9_-]{8,64}$/);
const done = () => {
  revalidatePath("/admin/discounts", "layout");
};

function payload(formData: FormData): unknown {
  try {
    return JSON.parse(String(formData.get("payload") ?? "{}"));
  } catch {
    return null;
  }
}

const toDb = (d: DiscountData) => ({ ...d, config: (d.config ?? Prisma.DbNull) as Prisma.InputJsonValue | typeof Prisma.DbNull });

export async function saveDiscount(_prev: DiscountFormState, formData: FormData): Promise<DiscountFormState> {
  const user = await requirePermission("discounts:manage");
  const idRaw = formData.get("id");
  const id = idRaw ? idSchema.safeParse(String(idRaw)) : null;
  if (idRaw && !id?.success) return { error: "Invalid discount id" };
  const parsed = parseDiscountValues(payload(formData));
  if (!parsed.ok) return { error: "Please fix the highlighted fields", fieldErrors: parsed.errors };
  const data = toDb(parsed.data);

  if (data.code) {
    const clash = await db.discount.findUnique({ where: { code: data.code }, select: { id: true } });
    if (clash && clash.id !== id?.data) return { error: "That code already exists", fieldErrors: { code: "Code already in use" } };
  }
  let savedId: string;
  try {
    if (id?.success) {
      const existing = await db.discount.findUnique({ where: { id: id.data }, select: { id: true, batchId: true } });
      if (!existing) return { error: "Discount not found" };
      // batch members keep their own unique code
      const { code, ...rest } = data;
      await db.discount.update({ where: { id: id.data }, data: existing.batchId ? rest : { ...rest, code } });
      savedId = id.data;
      await audit(user.id, "discount.update", { type: "Discount", id: savedId }, { title: data.title, type: data.type });
    } else {
      const c = await db.discount.create({ data: { ...data, createdById: user.id } });
      savedId = c.id;
      await audit(user.id, "discount.create", { type: "Discount", id: savedId }, { title: data.title, type: data.type, method: data.method });
    }
  } catch (e) {
    if (e instanceof Prisma.PrismaClientKnownRequestError && e.code === "P2002") return { error: "That code already exists", fieldErrors: { code: "Code already in use" } };
    throw e;
  }
  done();
  redirect(`/admin/discounts/${savedId}?saved=1`);
}

/* ---------------- bulk code generator ---------------- */

const genSchema = z.object({
  count: z.coerce.number().int().min(1).max(5000),
  prefix: z.string().max(20).default(""),
  suffix: z.string().max(20).default(""),
  length: z.coerce.number().int().min(4).max(24).default(8),
  charset: z.enum(["alnum", "letters", "digits"]).default("alnum"),
  safe: z.boolean().default(true),
  pattern: z.string().max(40).default(""),
});

export async function generateBatch(_prev: DiscountFormState, formData: FormData): Promise<DiscountFormState> {
  const user = await requirePermission("discounts:manage");
  if (!(await limitBy("discount-batch", user.id, 10, 3600))) return { error: "Too many batches generated. Try again later." };
  const parsed = parseDiscountValues(payload(formData), { batch: true });
  if (!parsed.ok) return { error: "Please fix the highlighted fields", fieldErrors: parsed.errors };
  let genRaw: unknown;
  try {
    genRaw = JSON.parse(String(formData.get("gen") ?? "{}"));
  } catch {
    return { error: "Invalid generator options" };
  }
  const g = genSchema.safeParse(genRaw);
  if (!g.success) return { error: "Check the generator options", fieldErrors: { count: "Quantity must be 1 to 5000" } };

  const opts = { pattern: g.data.pattern.trim() || undefined, prefix: g.data.prefix, suffix: g.data.suffix, length: g.data.length, charset: g.data.charset, safe: g.data.safe };
  const batchId = randomUUID();
  let codes: string[];
  try {
    codes = await generateUniqueCodes(g.data.count, opts, async (cands) => {
      const hits = await db.discount.findMany({ where: { code: { in: cands } }, select: { code: true } });
      return new Set(hits.map((h) => h.code!));
    });
  } catch (e) {
    return { error: e instanceof Error ? e.message : "Could not generate codes", fieldErrors: { pattern: "Adjust the pattern" } };
  }
  codes = codes.filter((c) => CODE_RE.test(c));

  const base = { ...toDb(parsed.data), method: "CODE" as const, batchId, createdById: user.id };
  const insert = async (list: string[]) => {
    for (let i = 0; i < list.length; i += 500) {
      await db.discount.createMany({ data: list.slice(i, i + 500).map((code) => ({ ...base, code })), skipDuplicates: true });
    }
  };
  await insert(codes);
  // verify, and top up if a concurrent request grabbed some of the codes between check and insert
  for (let round = 0; round < 3; round++) {
    const have = await db.discount.count({ where: { batchId } });
    if (have >= g.data.count) break;
    const extra = await generateUniqueCodes(g.data.count - have, opts, async (cands) => {
      const hits = await db.discount.findMany({ where: { code: { in: cands } }, select: { code: true } });
      return new Set(hits.map((h) => h.code!));
    });
    await insert(extra);
  }
  const final = await db.discount.count({ where: { batchId } });
  await audit(user.id, "discount.batch.create", { type: "DiscountBatch", id: batchId }, { count: final, title: parsed.data.title });
  done();
  redirect(`/admin/discounts/batches/${batchId}?created=${final}`);
}

/* ---------------- bulk row actions ---------------- */

const bulkSchema = z.object({
  op: z.enum(["activate", "deactivate", "delete", "duplicate"]),
  ids: z.array(idSchema).min(1).max(200),
});

async function freeCode(base: string): Promise<string> {
  const root = normalizeCode(base).slice(0, 32);
  for (let i = 1; i < 200; i++) {
    const c = `${root}-COPY${i === 1 ? "" : i}`;
    if (!(await db.discount.findUnique({ where: { code: c }, select: { id: true } }))) return c;
  }
  return `${root}-${randomUUID().slice(0, 6).toUpperCase()}`;
}

/** Form action for the list's bulk bar (checkboxes named "ids"). */
export async function bulkDiscountAction(formData: FormData): Promise<void> {
  const user = await requirePermission("discounts:manage");
  const p = bulkSchema.safeParse({ op: formData.get("op"), ids: formData.getAll("ids").map(String) });
  if (!p.success) redirect("/admin/discounts?notice=Select+at+least+one+discount");
  const { op, ids } = p.data;
  let n = 0;
  if (op === "activate" || op === "deactivate") {
    n = (await db.discount.updateMany({ where: { id: { in: ids } }, data: { isActive: op === "activate" } })).count;
  } else if (op === "delete") {
    n = (await db.discount.deleteMany({ where: { id: { in: ids } } })).count;
  } else {
    const rows = await db.discount.findMany({ where: { id: { in: ids } } });
    for (const r of rows) {
      const rest: Record<string, unknown> = { ...r };
      for (const k of ["id", "createdAt", "updatedAt", "usedCount", "batchId", "config"]) delete rest[k];
      const config = r.config;
      await db.discount.create({
        data: {
          ...(rest as Omit<typeof r, "id" | "createdAt" | "updatedAt" | "usedCount" | "batchId" | "config">), config: (config ?? Prisma.DbNull) as Prisma.InputJsonValue | typeof Prisma.DbNull,
          title: `Copy of ${r.title}`.slice(0, 120), code: r.code ? await freeCode(r.code) : null, isActive: false, createdById: user.id,
        },
      });
      n++;
    }
  }
  await audit(user.id, `discount.bulk.${op}`, undefined, { count: n, ids: ids.slice(0, 50) });
  done();
  redirect(`/admin/discounts?notice=${encodeURIComponent(`${n} discount(s): ${op}`)}`);
}

export async function batchAction(formData: FormData): Promise<void> {
  const user = await requirePermission("discounts:manage");
  const batchId = idSchema.safeParse(String(formData.get("batchId") ?? ""));
  const op = z.enum(["activate", "deactivate", "delete"]).safeParse(formData.get("op"));
  if (!batchId.success || !op.success) redirect("/admin/discounts/batches");
  const where = { batchId: batchId.data };
  const n =
    op.data === "delete" ? (await db.discount.deleteMany({ where })).count
      : (await db.discount.updateMany({ where, data: { isActive: op.data === "activate" } })).count;
  await audit(user.id, `discount.batch.${op.data}`, { type: "DiscountBatch", id: batchId.data }, { count: n });
  done();
  redirect(op.data === "delete" ? "/admin/discounts/batches" : `/admin/discounts/batches/${batchId.data}`);
}
