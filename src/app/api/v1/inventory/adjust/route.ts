import { z } from "zod";
import { apiError, apiJson, authenticateApiKey } from "@/lib/api-keys/auth";
import { db } from "@/lib/db";
import { adjustStockAtomic, planAdjust } from "@/lib/inventory/adjust";
import { logStockChange } from "@/lib/inventory/log";
import { bustProductCaches } from "@/lib/products/save-core";
import { audit } from "@/lib/guard";
import { withApiTiming } from "@/lib/speed/timing";

const body = z
  .object({
    variant_id: z.string().min(1).max(40).optional(),
    sku: z.string().min(1).max(100).optional(),
    mode: z.enum(["set", "add", "subtract"]).default("add"),
    quantity: z.number().int().min(0).max(10_000_000),
    reason: z.enum(["manual", "restock", "correction", "return", "import", "damage"]).default("manual"),
    note: z.string().max(300).optional(),
  })
  .strict()
  .refine((b) => Boolean(b.variant_id) !== Boolean(b.sku), "Provide exactly one of variant_id or sku");

export const POST = withApiTiming("POST /api/v1/inventory/adjust", async (req: Request) => {
  const a = await authenticateApiKey(req, "inventory:write");
  if (!a.ok) return a.response;
  if (!(req.headers.get("content-type") ?? "").includes("application/json")) return apiError(415, "unsupported_media_type", "Send application/json");
  const raw = await req.text();
  if (raw.length > 4096) return apiError(413, "payload_too_large", "Body too large");
  let json: unknown;
  try {
    json = JSON.parse(raw);
  } catch {
    return apiError(400, "invalid_json", "Body is not valid JSON");
  }
  const p = body.safeParse(json);
  if (!p.success) return apiError(422, "validation_failed", p.error.issues.map((i) => `${i.path.join(".") || "body"}: ${i.message}`).slice(0, 5).join("; "));

  const v = await db.productVariant.findUnique({
    where: p.data.variant_id ? { id: p.data.variant_id } : { sku: p.data.sku! },
    select: { id: true, allowBackorder: true, product: { select: { slug: true } } },
  });
  if (!v) return apiError(404, "not_found", "Variant not found");
  const plan = planAdjust(p.data.mode, p.data.quantity, v.allowBackorder);
  if (!plan.ok) return apiError(422, "invalid_quantity", plan.error);

  const res = await db.$transaction(async (tx) => {
    const r = await adjustStockAtomic(tx, v.id, plan);
    if (r.ok && r.delta !== 0) await logStockChange(tx, { variantId: v.id, delta: r.delta, reason: p.data.reason, note: p.data.note ? `[api] ${p.data.note}` : "[api]", stockAfter: r.after });
    return r;
  });
  if (!res.ok) return apiError(409, "insufficient_stock", res.error);
  await audit(null, "api.inventory.adjust", { type: "ProductVariant", id: v.id }, { keyId: a.auth.keyId, mode: p.data.mode, before: res.before, after: res.after }).catch(() => {});
  bustProductCaches([v.product.slug]);
  return apiJson({ data: { variant_id: v.id, before: res.before, after: res.after, delta: res.delta } });
});
