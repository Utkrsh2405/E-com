import Link from "next/link";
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
      {!(await isStorageConfigured()) && (
        <div role="alert" className="mb-4 rounded-md border border-amber-400 bg-amber-50 p-4 text-sm text-amber-900">
          <p className="font-semibold">{STORAGE_SETUP_MESSAGE}</p>
          <p className="mt-1">
            Enter your bucket details (Amazon S3, Cloudflare R2, Supabase, DigitalOcean Spaces, Backblaze B2, MinIO) or a Vercel Blob token in{" "}
            <Link href="/admin/settings/storage" className="font-medium underline">
              Settings, Storage
            </Link>
            . No redeploy needed.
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
