/* eslint-disable @next/next/no-img-element -- media hosts are admin-configured; avoid next/image remotePatterns coupling */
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
      src={image.url}
      alt={image.alt ?? ""}
      width={image.width ?? undefined}
      height={image.height ?? undefined}
      sizes={sizes}
      loading={priority ? "eager" : "lazy"}
      decoding="async"
      fetchPriority={priority ? "high" : "auto"}
      className={`object-cover ${className}`}
    />
  );
}
