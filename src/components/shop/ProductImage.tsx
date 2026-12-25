/* eslint-disable @next/next/no-img-element -- media hosts are admin-configured; avoid next/image remotePatterns coupling */
import { responsive } from "@/lib/media/responsive";
export function ProductImage({
  image,
  className = "",
  priority = false,
  sizes,
}: {
  image: { url: string; alt: string | null; width?: number | null; height?: number | null } | null | undefined;
  className?: string;
  priority?: boolean;
  sizes?: string;
}) {
  if (!image) return <div className={`bg-surface-muted ${className}`} aria-hidden />;
  return (
    <img
      {...responsive(image.url, sizes ?? "(min-width: 1024px) 25vw, 50vw")}
      alt={image.alt ?? ""}
      width={image.width ?? undefined}
      height={image.height ?? undefined}
      loading={priority ? "eager" : "lazy"}
      decoding="async"
      fetchPriority={priority ? "high" : "auto"}
      className={`object-cover ${className}`}
    />
  );
}
