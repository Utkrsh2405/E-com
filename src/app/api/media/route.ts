import { randomUUID } from "node:crypto";
import { NextResponse } from "next/server";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { db } from "@/lib/db";
import { audit, ForbiddenError, requirePermission } from "@/lib/guard";
import { limitBy } from "@/lib/rate-limit";
import { getStorage, isStorageNotConfigured, STORAGE_SETUP_MESSAGE, type StorageDriver } from "@/lib/media";
import { ALLOWED_MIME, MAX_UPLOAD_BYTES, imageSize, normalizeFolder, sanitizeFilename, sniffMime } from "@/lib/media/validate";


const fieldsSchema = z.object({
  folder: z.string().max(200).optional(),
  altText: z.string().max(500).optional(),
});

export async function POST(req: Request) {
  let user;
  try {
    user = await requirePermission("media:write");
  } catch (e) {
    if (e instanceof ForbiddenError) return NextResponse.json({ error: e.message }, { status: 403 });
    throw e;
  }

  const cl = req.headers.get("content-length");
  const declared = cl === null ? NaN : Number(cl);
  if (!Number.isFinite(declared)) return NextResponse.json({ error: "Content-Length required" }, { status: 411 });
  if (declared > 61 * 1024 * 1024) return NextResponse.json({ error: "Request too large (max 60MB total)" }, { status: 413 });
  if (!(await limitBy("media-upload", user.id, 60, 3600))) return NextResponse.json({ error: "Too many uploads; try again later" }, { status: 429 });

  const form = await req.formData().catch(() => null);
  if (!form) return NextResponse.json({ error: "Expected multipart form data" }, { status: 400 });
  const fields = fieldsSchema.safeParse({
    folder: form.get("folder") ?? undefined,
    altText: form.get("altText") ?? undefined,
  });
  if (!fields.success) return NextResponse.json({ error: "Invalid fields" }, { status: 400 });
  const folder = normalizeFolder(fields.data.folder);

  const files = form.getAll("file").filter((f): f is File => f instanceof File);
  if (!files.length) return NextResponse.json({ error: "No file provided" }, { status: 400 });
  if (files.length > 20) return NextResponse.json({ error: "Max 20 files per request" }, { status: 400 });

  let storage: StorageDriver;
  try {
    storage = await getStorage();
  } catch (e) {
    if (isStorageNotConfigured(e)) return NextResponse.json({ error: STORAGE_SETUP_MESSAGE, code: "StorageNotConfigured" }, { status: 503 });
    throw e;
  }
  const created: { id: string; url: string }[] = [];
  const errors: { name: string; error: string }[] = [];

  if (files.reduce((n, f) => n + f.size, 0) > 60 * 1024 * 1024)
    return NextResponse.json({ error: "Request too large (max 60MB total)" }, { status: 413 });

  for (const file of files) {
    if (!ALLOWED_MIME[file.type]) {
      errors.push({ name: file.name, error: "Unsupported type (jpeg, png, webp, avif, gif only)" });
      continue;
    }
    if (file.size > MAX_UPLOAD_BYTES) {
      errors.push({ name: file.name, error: "File exceeds 10MB" });
      continue;
    }
    const buf = Buffer.from(await file.arrayBuffer());
    const sniffed = sniffMime(buf);
    if (!sniffed || sniffed !== file.type) {
      errors.push({ name: file.name, error: "File content does not match its type" });
      continue;
    }

    const key = `${folder === "/" ? "" : folder.slice(1) + "/"}${randomUUID()}-${sanitizeFilename(file.name, ALLOWED_MIME[sniffed])}`;
    try {
      const { url } = await storage.put(key, buf, sniffed);
      const dims = imageSize(buf, sniffed);
      let asset;
      try {
        asset = await db.mediaAsset.create({
          data: {
            key,
            url,
            mimeType: sniffed,
            sizeBytes: buf.length,
            folder,
            altText: fields.data.altText || null,
            width: dims?.width,
            height: dims?.height,
          },
        });
      } catch (e) {
        await storage.delete(key).catch(() => {});
        throw e;
      }
      created.push({ id: asset.id, url });
      await audit(user.id, "media.upload", { type: "MediaAsset", id: asset.id }, { key, sizeBytes: buf.length, folder }).catch(() => {});
    } catch {
      errors.push({ name: file.name, error: "Upload failed" });
    }
  }

  if (created.length) revalidatePath("/admin/media");
  return NextResponse.json({ created, errors }, { status: created.length ? 201 : 400 });
}
