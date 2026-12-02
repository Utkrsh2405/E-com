import { NextResponse } from "next/server";
import { auth } from "@/auth";
import { db } from "@/lib/db";
import { audit } from "@/lib/guard";
import { limitBy } from "@/lib/rate-limit";
import { getStorage, isOwnPublicUrlRuntime, isStorageNotConfigured, STORAGE_SETUP_MESSAGE, type StorageDriver } from "@/lib/media";
import { AVATAR_MAX_BYTES, avatarKeyFromUrl, newAvatarKey, sniffImageType } from "@/lib/users/avatar";

const json = (body: Record<string, unknown>, status = 200) => NextResponse.json(body, { status, headers: { "Cache-Control": "no-store" } });

/** Cookie-authenticated mutation: refuse cross-origin requests outright. */
function sameOrigin(req: Request): boolean {
  const site = req.headers.get("sec-fetch-site");
  if (site && site !== "same-origin" && site !== "none") return false;
  const origin = req.headers.get("origin");
  if (!origin) return true; // non-browser / same-origin navigations omit it; cookies are SameSite=Lax anyway
  try {
    return new URL(origin).host === (req.headers.get("x-forwarded-host") ?? req.headers.get("host"));
  } catch {
    return false;
  }
}

async function currentUser() {
  const session = await auth();
  const id = session?.user?.id;
  if (!id) return null;
  const u = await db.user.findUnique({ where: { id }, select: { id: true, image: true, isActive: true } });
  return u?.isActive ? u : null;
}

export async function POST(req: Request) {
  if (!sameOrigin(req)) return json({ error: "Forbidden" }, 403);
  const user = await currentUser();
  if (!user) return json({ error: "Not signed in" }, 401);
  if (!(await limitBy("avatar:user", user.id, 10, 600))) return json({ error: "Too many uploads. Try again later." }, 429);

  // Require a declared length so an unbounded chunked body cannot be buffered into memory.
  const declared = Number(req.headers.get("content-length") ?? NaN);
  if (!Number.isFinite(declared) || declared <= 0) return json({ error: "Length required." }, 411);
  if (declared > AVATAR_MAX_BYTES + 64 * 1024) return json({ error: "Image must be 2 MB or smaller." }, 413);

  let file: FormDataEntryValue | null;
  try {
    file = (await req.formData()).get("file");
  } catch {
    return json({ error: "Invalid upload." }, 400);
  }
  if (!(file instanceof File)) return json({ error: "No file provided." }, 400);
  if (file.size === 0 || file.size > AVATAR_MAX_BYTES) return json({ error: "Image must be 2 MB or smaller." }, 413);

  const bytes = Buffer.from(await file.arrayBuffer());
  const kind = sniffImageType(bytes); // magic bytes decide; filename and declared type are ignored
  if (!kind) return json({ error: "Use a JPEG, PNG or WebP image." }, 415);

  let storage: StorageDriver;
  try {
    storage = await getStorage();
  } catch (e) {
    if (isStorageNotConfigured(e)) return json({ error: STORAGE_SETUP_MESSAGE, code: "StorageNotConfigured" }, 503);
    throw e;
  }
  const key = newAvatarKey(user.id, kind.ext);
  let url: string;
  try {
    ({ url } = await storage.put(key, bytes, kind.mime));
  } catch {
    return json({ error: "Could not store the image. Try again." }, 502);
  }
  await db.user.update({ where: { id: user.id }, data: { image: url } });
  const oldKey = (await isOwnPublicUrlRuntime(user.image)) ? avatarKeyFromUrl(user.image, user.id) : null;
  if (oldKey && oldKey !== key) await storage.delete(oldKey).catch(() => {});
  await audit(user.id, "account.avatar_changed", { type: "User", id: user.id }).catch(() => {});
  return json({ ok: true, url });
}

export async function DELETE(req: Request) {
  if (!sameOrigin(req)) return json({ error: "Forbidden" }, 403);
  const user = await currentUser();
  if (!user) return json({ error: "Not signed in" }, 401);
  if (!(await limitBy("avatar:user", user.id, 10, 600))) return json({ error: "Too many requests." }, 429);
  const oldKey = (await isOwnPublicUrlRuntime(user.image)) ? avatarKeyFromUrl(user.image, user.id) : null;
  await db.user.update({ where: { id: user.id }, data: { image: null } });
  if (oldKey) await Promise.resolve().then(() => getStorage().then((s) => s.delete(oldKey))).catch(() => {});
  await audit(user.id, "account.avatar_removed", { type: "User", id: user.id }).catch(() => {});
  return json({ ok: true });
}
