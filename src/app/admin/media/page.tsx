import { db } from "@/lib/db";
import { requirePermission } from "@/lib/guard";
import { PageHeader } from "@/components/ui";
import { MediaManager } from "./media-manager";


export default async function MediaPage({ searchParams }: { searchParams: Promise<{ folder?: string }> }) {
  await requirePermission("media:write");
  const { folder } = await searchParams;
  const [folders, assets] = await Promise.all([
    db.mediaAsset.groupBy({ by: ["folder"], _count: { _all: true }, orderBy: { folder: "asc" } }),
    db.mediaAsset.findMany({
      where: folder ? { folder } : undefined,
      orderBy: { createdAt: "desc" },
      take: 200,
      include: { _count: { select: { products: true } } },
    }),
  ]);
  return (
    <div>
      <PageHeader title="Media library" description="Upload and manage images used across your store." />
      <MediaManager
        activeFolder={folder ?? null}
        folders={folders.map((f) => ({ folder: f.folder, count: f._count._all }))}
        assets={assets.map((a) => ({
          id: a.id,
          url: a.url,
          altText: a.altText,
          folder: a.folder,
          mimeType: a.mimeType,
          sizeBytes: a.sizeBytes,
          width: a.width,
          height: a.height,
          usedBy: a._count.products,
        }))}
      />
    </div>
  );
}
