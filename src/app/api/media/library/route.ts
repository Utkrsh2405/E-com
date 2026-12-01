import { NextResponse } from "next/server";
import { z } from "zod";
import { auth } from "@/auth";
import { db } from "@/lib/db";

const PAGE_SIZE = 30;

const querySchema = z.object({
  folder: z.string().trim().max(200).optional(),
  q: z.string().trim().max(100).optional(),
  cursor: z.string().trim().max(64).optional(),
});

/** Image-only media listing for the page editor's picker. Either pages:write or media:write is enough. */
export async function GET(req: Request) {
  const session = await auth();
  if (!session?.user) return NextResponse.json({ error: "Not authenticated" }, { status: 401 });
  const perms = session.user.permissions ?? [];
  if (!perms.includes("pages:write") && !perms.includes("media:write"))
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });

  const sp = new URL(req.url).searchParams;
  const parsed = querySchema.safeParse({
    folder: sp.get("folder") || undefined,
    q: sp.get("q") || undefined,
    cursor: sp.get("cursor") || undefined,
  });
  if (!parsed.success) return NextResponse.json({ error: "Invalid query" }, { status: 400 });
  const { folder, q, cursor } = parsed.data;

  const rows = await db.mediaAsset.findMany({
    where: {
      mimeType: { startsWith: "image/" },
      ...(folder ? { folder } : {}),
      ...(q ? { OR: [{ altText: { contains: q, mode: "insensitive" } }, { key: { contains: q, mode: "insensitive" } }] } : {}),
    },
    orderBy: [{ createdAt: "desc" }, { id: "desc" }],
    take: PAGE_SIZE + 1,
    ...(cursor ? { cursor: { id: cursor }, skip: 1 } : {}),
    select: { id: true, url: true, altText: true, mimeType: true, width: true, height: true, folder: true },
  });
  const hasMore = rows.length > PAGE_SIZE;
  const items = hasMore ? rows.slice(0, PAGE_SIZE) : rows;

  let folders: string[] | undefined;
  if (!cursor) {
    const g = await db.mediaAsset.groupBy({ by: ["folder"], where: { mimeType: { startsWith: "image/" } }, orderBy: { folder: "asc" }, take: 200 });
    folders = g.map((f) => f.folder);
  }
  return NextResponse.json({ items, nextCursor: hasMore ? items[items.length - 1].id : null, folders });
}
