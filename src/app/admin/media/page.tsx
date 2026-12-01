import { db } from "@/lib/db";
import { requirePermission } from "@/lib/guard";
import { PageHeader } from "@/components/ui";
import { isStorageConfigured, STORAGE_SETUP_MESSAGE } from "@/lib/media";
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
      {!isStorageConfigured() && (
        <div role="alert" className="mb-4 rounded-md border border-amber-400 bg-amber-50 p-4 text-sm text-amber-900">
          <p className="font-semibold">{STORAGE_SETUP_MESSAGE}</p>
          <p className="mt-1">
            In Vercel: Storage tab, create a Blob store and connect it to this project (adds BLOB_READ_WRITE_TOKEN), then redeploy. Or set S3_BUCKET,
            S3_ACCESS_KEY_ID and S3_SECRET_ACCESS_KEY (plus S3_ENDPOINT, S3_REGION, S3_PUBLIC_URL for R2, Supabase or Spaces).
          </p>
        </div>
      )}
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
