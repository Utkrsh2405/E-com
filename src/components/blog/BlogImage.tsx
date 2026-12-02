/* eslint-disable @next/next/no-img-element -- media hosts are admin-configured; matches ProductImage */
export function BlogImage({ src, alt, priority = false, className = "", sizes }: { src: string; alt?: string | null; priority?: boolean; className?: string; sizes?: string }) {
  return (
    <img
      src={src}
      alt={alt ?? ""}
      width={1200}
      height={630}
      sizes={sizes}
      loading={priority ? "eager" : "lazy"}
      decoding="async"
      fetchPriority={priority ? "high" : "auto"}
      className={`aspect-[1200/630] w-full object-cover ${className}`}
    />
  );
}
