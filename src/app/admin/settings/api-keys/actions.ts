"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { db } from "@/lib/db";
import { audit, requirePermission } from "@/lib/guard";
import { limitBy } from "@/lib/rate-limit";
import { API_SCOPES, generateApiKey } from "@/lib/api-keys/tokens";

export type CreateResult = { ok: true; key: string; prefix: string } | { ok: false; error: string };

const createSchema = z.object({
  name: z.string().trim().min(1, "Name is required").max(80),
  scopes: z.array(z.enum(API_SCOPES)).min(1, "Pick at least one scope").max(API_SCOPES.length),
});

/** The full key is returned exactly once; only its sha256 hash and an 8-char prefix are stored. */
export async function createApiKey(input: unknown): Promise<CreateResult> {
  const user = await requirePermission("api-keys:manage");
  if (!(await limitBy("api-key-create", user.id, 10, 3600))) return { ok: false, error: "Too many keys created. Try again later." };
  const p = createSchema.safeParse(input);
  if (!p.success) return { ok: false, error: p.error.issues[0]?.message ?? "Invalid input" };
  if ((await db.apiKey.count({ where: { revokedAt: null } })) >= 50) return { ok: false, error: "Limit of 50 active keys reached. Revoke unused keys first." };

  const { key, prefix, hash } = generateApiKey();
  const row = await db.apiKey.create({ data: { name: p.data.name, prefix, keyHash: hash, scopes: [...new Set(p.data.scopes)], createdById: user.id } });
  await audit(user.id, "api-key.create", { type: "ApiKey", id: row.id }, { name: row.name, scopes: row.scopes, prefix });
  revalidatePath("/admin/settings/api-keys");
  return { ok: true, key, prefix };
}

export async function revokeApiKey(id: string): Promise<{ ok: boolean; error?: string }> {
  const user = await requirePermission("api-keys:manage");
  const idp = z.string().min(1).max(40).safeParse(id);
  if (!idp.success) return { ok: false, error: "Invalid key" };
  const r = await db.apiKey.updateMany({ where: { id: idp.data, revokedAt: null }, data: { revokedAt: new Date() } });
  if (!r.count) return { ok: false, error: "Key not found or already revoked" };
  await audit(user.id, "api-key.revoke", { type: "ApiKey", id: idp.data });
  revalidatePath("/admin/settings/api-keys");
  return { ok: true };
}
