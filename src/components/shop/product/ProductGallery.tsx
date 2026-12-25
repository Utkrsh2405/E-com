"use client";

import { responsive } from "@/lib/media/responsive";
import { ImagePlaceholder } from "@/components/shop/ProductImage";
import { useCallback, useEffect, useRef, useState } from "react";
import { useProductState } from "./ProductState";

/* eslint-disable @next/next/no-img-element -- admin-configured media hosts */

/** Thumbnails + hover zoom + swipe + lightbox. Switches to the selected variant's image. */
export function ProductGallery({ layout = "thumbs", className = "" }: { layout?: "thumbs" | "stack"; className?: string }) {
  const { product, variant } = useProductState();
  const images = product.images;
  const [index, setIndex] = useState(0);
  const [zoom, setZoom] = useState<{ x: number; y: number } | null>(null);
  const [lightbox, setLightbox] = useState(false);
  const touch = useRef<number | null>(null);
  const dialogRef = useRef<HTMLDivElement>(null);

  // Variant -> its image
  const mediaId = variant?.imageMediaId ?? null;
  const [prevMedia, setPrevMedia] = useState(mediaId);
  if (mediaId !== prevMedia) {
    setPrevMedia(mediaId);
    const i = mediaId ? images.findIndex((im) => im.id === mediaId) : -1;
    if (i >= 0) setIndex(i);
  }

  const go = useCallback((d: number) => setIndex((i) => (images.length ? (i + d + images.length) % images.length : 0)), [images.length]);

  useEffect(() => {
    if (!lightbox) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setLightbox(false);
      else if (e.key === "ArrowLeft") go(-1);
      else if (e.key === "ArrowRight") go(1);
    };
    document.addEventListener("keydown", onKey);
    document.body.style.overflow = "hidden";
    dialogRef.current?.focus();
    return () => {
      document.removeEventListener("keydown", onKey);
      document.body.style.overflow = "";
    };
  }, [lightbox, go]);

  if (images.length === 0) return <ImagePlaceholder className={`aspect-square w-full rounded-2xl ${className}`} label="No image available" />;
  const cur = images[Math.min(index, images.length - 1)];

  const onMove = (e: React.MouseEvent<HTMLDivElement>) => {
    const r = e.currentTarget.getBoundingClientRect();
    setZoom({ x: ((e.clientX - r.left) / r.width) * 100, y: ((e.clientY - r.top) / r.height) * 100 });
  };

  if (layout === "stack") {
    return (
      <div className={`space-y-3 ${className}`}>
        {images.map((im, i) => (
          <img key={im.id} {...responsive(im.url, "(min-width: 768px) 50vw, 100vw")} alt={im.alt ?? product.title} width={im.width ?? 1200} height={im.height ?? 1500} loading={i === 0 ? "eager" : "lazy"} fetchPriority={i === 0 ? "high" : "auto"} decoding="async" className="aspect-[4/5] w-full rounded-lg object-cover" />
        ))}
      </div>
    );
  }

  return (
    <div className={className}>
      <div
        className="group relative aspect-square cursor-zoom-in touch-pan-y overflow-hidden rounded-2xl bg-surface-muted"
        onMouseMove={onMove}
        onMouseLeave={() => setZoom(null)}
        onClick={() => setLightbox(true)}
        onTouchStart={(e) => void (touch.current = e.touches[0].clientX)}
        onTouchEnd={(e) => {
          if (touch.current === null) return;
          const dx = e.changedTouches[0].clientX - touch.current;
          touch.current = null;
          if (Math.abs(dx) > 40) go(dx < 0 ? 1 : -1);
        }}
      >
        <img
          key={cur.id}
          {...responsive(cur.url, "(min-width: 768px) 50vw, 100vw")}
          alt={cur.alt ?? product.title}
          width={cur.width ?? 1200}
          height={cur.height ?? 1200}
          loading="eager"
          fetchPriority="high"
          decoding="async"
          draggable={false}
          className="h-full w-full object-cover transition-transform duration-150"
          style={zoom ? { transform: "scale(2)", transformOrigin: `${zoom.x}% ${zoom.y}%` } : undefined}
        />
        {images.length > 1 && (
          <>
            <button type="button" aria-label="Previous image" onClick={(e) => { e.stopPropagation(); go(-1); }} className="absolute left-2 top-1/2 hidden h-9 w-9 -translate-y-1/2 rounded-full bg-surface/90 shadow group-hover:block max-md:block">‹</button>
            <button type="button" aria-label="Next image" onClick={(e) => { e.stopPropagation(); go(1); }} className="absolute right-2 top-1/2 hidden h-9 w-9 -translate-y-1/2 rounded-full bg-surface/90 shadow group-hover:block max-md:block">›</button>
            <span className="absolute bottom-2 right-2 rounded bg-black/60 px-2 py-0.5 text-xs text-white" aria-live="polite">{index + 1} / {images.length}</span>
          </>
        )}
      </div>
      {images.length > 1 && (
        <ul className="mt-3 flex gap-2 overflow-x-auto pb-1" aria-label="Product images">
          {images.map((im, i) => (
            <li key={im.id} className="shrink-0">
              <button type="button" onClick={() => setIndex(i)} aria-label={`Show image ${i + 1}`} aria-current={i === index} className={`block overflow-hidden rounded-lg border-2 ${i === index ? "border-accent" : "border-transparent hover:border-border-strong"}`}>
                <img {...responsive(im.url, "72px")} alt="" width={72} height={72} loading="lazy" decoding="async" className="h-16 w-16 object-cover sm:h-[72px] sm:w-[72px]" />
              </button>
            </li>
          ))}
        </ul>
      )}
      {lightbox && (
        <div ref={dialogRef} tabIndex={-1} role="dialog" aria-modal="true" aria-label="Image viewer" className="fixed inset-0 z-[60] flex items-center justify-center bg-black/90 p-4 outline-none" onClick={() => setLightbox(false)}>
          <button type="button" aria-label="Close" onClick={() => setLightbox(false)} className="absolute right-4 top-4 rounded-full bg-white/10 px-3 py-1 text-white">Close</button>
          {images.length > 1 && <button type="button" aria-label="Previous image" onClick={(e) => { e.stopPropagation(); go(-1); }} className="absolute left-4 rounded-full bg-white/10 px-3 py-2 text-2xl text-white">‹</button>}
          <img src={cur.url} alt={cur.alt ?? product.title} onClick={(e) => e.stopPropagation()} className="max-h-full max-w-full object-contain" />
          {images.length > 1 && <button type="button" aria-label="Next image" onClick={(e) => { e.stopPropagation(); go(1); }} className="absolute right-4 rounded-full bg-white/10 px-3 py-2 text-2xl text-white">›</button>}
        </div>
      )}
    </div>
  );
}
