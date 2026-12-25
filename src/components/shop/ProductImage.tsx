/* eslint-disable @next/next/no-img-element -- media hosts are admin-configured; avoid next/image remotePatterns coupling */
import { responsive } from "@/lib/media/responsive";

/** Shown when a product has no photo: a soft tile with a picture outline instead of an empty box. */
export function ImagePlaceholder({ className = "", label }: { className?: string; label?: string }) {
  return (
    <div
      className={`flex items-center justify-center bg-surface-muted text-muted ${className}`}
      {...(label ? { role: "img", "aria-label": label } : { "aria-hidden": true })}
    >
      <svg viewBox="0 0 48 48" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinejoin="round" strokeLinecap="round" className="w-1/4 max-w-16 opacity-45">
        <rect x="7" y="9" width="34" height="30" rx="4" />
        <circle cx="17" cy="19" r="3.5" />
        <path d="m8 34 9-8 6 5 8-9 9 9" />
      </svg>
    </div>
  );
}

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
  if (!image) return <ImagePlaceholder className={className} />;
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
