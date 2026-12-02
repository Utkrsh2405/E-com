import { NextResponse } from "next/server";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { db } from "@/lib/db";
import { audit, ForbiddenError, requirePermission } from "@/lib/guard";
import { getStorage } from "@/lib/media";
import { normalizeFolder } from "@/lib/media/validate";

type Ctx = { params: Promise<{ id: string }> };

const patchSchema = z.object({
  altText: z.string().max(500).nullable().optional(),
  folder: z.string().max(200).optional(),
});

async function guard() {
  try {
    return { user: await requirePermission("media:write") };
  } catch (e) {
    if (e instanceof ForbiddenError) return { res: NextResponse.json({ error: e.message }, { status: 403 }) };
    throw e;
  }
}

export async function PATCH(req: Request, { params }: Ctx) {
  const g = await guard();
  if (!g.user) return g.res;
  const { id } = await params;
  const body = patchSchema.safeParse(await req.json().catch(() => null));
  if (!body.success) return NextResponse.json({ error: "Invalid input" }, { status: 400 });
  const data = {
    ...(body.data.altText !== undefined && { altText: body.data.altText?.trim() || null }),
    ...(body.data.folder !== undefined && { folder: normalizeFolder(body.data.folder) }),
  };
  const asset = await db.mediaAsset.update({ where: { id }, data }).catch((e: { code?: string }) => {
    if (e?.code === "P2025") return null;
    throw e;
  });
  if (!asset) return NextResponse.json({ error: "Not found" }, { status: 404 });
  await audit(g.user.id, "media.update", { type: "MediaAsset", id }, { fields: Object.keys(data) });
  revalidatePath("/admin/media");
  return NextResponse.json({ ok: true });
}

/** Refuses with 409 when used by products, unless ?force=1 (links are cascade-removed). */
export async function DELETE(req: Request, { params }: Ctx) {
  const g = await guard();
  if (!g.user) return g.res;
  const { id } = await params;
  const asset = await db.mediaAsset.findUnique({ where: { id }, include: { _count: { select: { products: true } } } });
  if (!asset) return NextResponse.json({ error: "Not found" }, { status: 404 });
  const used = asset._count.products;
  if (used > 0 && new URL(req.url).searchParams.get("force") !== "1")
    return NextResponse.json({ error: `Used by ${used} product(s)`, usedBy: used }, { status: 409 });
  await db.mediaAsset.delete({ where: { id } });
  await getStorage().then((s) => s.delete(asset.key)).catch(() => {});
  await audit(g.user.id, "media.delete", { type: "MediaAsset", id }, { key: asset.key, usedBy: used });
  revalidatePath("/admin/media");
  return NextResponse.json({ ok: true });
}
