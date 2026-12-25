/* eslint-disable @next/next/no-img-element -- media hosts are admin-configured */
import { responsive } from "@/lib/media/responsive";
import Link from "next/link";
import { memo, type CSSProperties, type ReactNode } from "react";
import { z } from "zod";
import { ProductCard } from "@/components/shop/ProductCard";
import { AnimatedSection } from "./animated-section";
import { BLOCK_CATEGORIES, Btn, box, objectPos, type BlockCategory, type BlockDef, type RenderCtx } from "./block-utils";
import { CustomCode as CustomCodeFrame } from "./custom-code";
import { FEATURE_ICONS, FeatureIconSvg } from "./icons";
import { Markdown } from "./markdown";
import { ButtonBlock, Divider, Heading, ImageBlock, Section, TextBlock, VideoBlock } from "./new-blocks";
import { AccordionBlock, BenefitsStrip, BlogPostsGrid, ComparisonTable, ContactFormBlock, ContactMap, LogoCloud, NewsletterSignup, PricingTable, ProductSpotlight, StatsCounters, TeamMembers, Timeline, TrustBadges, VideoTextSplit } from "./more-blocks";
import { BeforeAfter, CountdownTimer, CouponBanner, ImageHotspots, MarqueeTicker, SocialFeed, TabsBlock, TestimonialSlider } from "./advanced-blocks";
import { optionalUrlField, parseVideoUrl, safeHref } from "./safe";
import {
  ASPECT_CSS,
  MAX_IMAGES,
  MAX_ITEMS,
  blockSchema,
  focalPointSchema,
  imageListSchema,
  imageSchema,
  linkSchema,
  migrateImage,
  migrateLink,
  slugField,
  text,
  type StyleProps,
} from "./shared";
import { buildBlockStyles, innerClass, legacyStyleClasses } from "./style-css";
import { MAX_CHILDREN, MAX_DEPTH, MAX_TOTAL_BLOCKS, flatten, isContainerType, newId, type Block } from "./tree";

export { STYLE_FIELDS, type FieldKind, type FieldSpec } from "./fields";
export { FEATURE_ICONS } from "./icons";
export { styleSchema, type StyleProps, type ImageValue, type LinkValue } from "./shared";
export { BLOCK_CATEGORIES, type BlockCategory, type BlockDef, type RenderCtx } from "./block-utils";
export type { Block } from "./tree";

/* ---------- block definitions ---------- */

const ctaLinkSchema = z.object({
  label: text(60),
  href: optionalUrlField,
  style: z.enum(["primary", "secondary"]).default("primary"),
});

const heroSchema = blockSchema(
  {
    heading: text(200, "Welcome to our store"),
    subheading: text(400),
    image: imageSchema,
    overlay: z.coerce.number().int().min(0).max(90).default(40),
    ctas: z.array(ctaLinkSchema).max(2).default([]),
    align: z.enum(["left", "center", "right"]).default("center"),
    height: z.enum(["small", "medium", "large"]).default("medium"),
    focalPoint: focalPointSchema,
    imageFit: z.enum(["cover", "contain", "fill"]).default("cover"),
  },
  (o) => {
    migrateImage(o, "imageUrl", null, "image");
    if (o.ctas === undefined && (o.ctaLabel !== undefined || o.ctaHref !== undefined)) {
      o.ctas = [{ label: o.ctaLabel ?? "", href: o.ctaHref ?? "", style: "primary" }];
    }
    if (o.height === undefined && o.size !== undefined) o.height = o.size;
  },
);
type HeroProps = z.output<typeof heroSchema>;

const HeroBanner: BlockDef<HeroProps> = {
  type: "HeroBanner",
  label: "Hero banner",
  description: "Large heading with background image, overlay and up to two buttons.",
  category: "Hero",
  icon: "hero",
  legacyPad: "py-0",
  schema: heroSchema,
  defaults: heroSchema.parse({}),
  fields: [
    { name: "heading", label: "Headline", kind: "text", max: 200, inline: true },
    { name: "subheading", label: "Subheadline", kind: "textarea", max: 400, inline: true },
    { name: "image", label: "Background image", kind: "image" },
    { name: "overlay", label: "Image darkness (%)", kind: "range", min: 0, max: 90, step: 5, default: 40 },
    { name: "focalPoint", label: "Image focal point", kind: "focalPoint" },
    { name: "imageFit", label: "Image fit", kind: "select", options: ["cover", "contain", "fill"], default: "cover" },
    {
      name: "ctas",
      label: "Buttons",
      kind: "items",
      maxItems: 2,
      itemLabelField: "label",
      fields: [
        { name: "label", label: "Label", kind: "text", max: 60 },
        { name: "href", label: "Link", kind: "url" },
        { name: "style", label: "Style", kind: "select", options: ["primary", "secondary"], default: "primary" },
      ],
    },
    { name: "height", label: "Height", kind: "select", options: ["small", "medium", "large"], default: "medium" },
    { name: "align", label: "Alignment", kind: "select", options: ["left", "center", "right"], default: "center" },
  ],
  render: (p, ctx) => {
    const img = safeHref(p.image.url);
    const h = p.height === "small" ? "min-h-[240px]" : p.height === "large" ? "min-h-[560px]" : "min-h-[400px]";
    const al = p.align === "center" ? "text-center" : p.align === "right" ? "text-right" : "text-left";
    const mx = p.align === "center" ? "mx-auto" : p.align === "right" ? "ml-auto" : "";
    const ctas = p.ctas.flatMap((c) => {
      const href = safeHref(c.href);
      return c.label && href ? [{ ...c, href }] : [];
    });
    const jc = p.align === "center" ? "justify-center" : p.align === "right" ? "justify-end" : "justify-start";
    return (
      <div className={`relative flex items-center overflow-hidden bg-neutral-900 text-white ${h}`}>
        {img && (
          <img
            {...responsive(img)}
            alt={p.image.alt}
            fetchPriority="high"
            className="absolute inset-0 h-full w-full"
            style={{ opacity: (100 - p.overlay) / 100, objectFit: p.imageFit, objectPosition: objectPos(p.focalPoint) }}
          />
        )}
        <div className={`relative py-12 ${box(ctx, "max-w-6xl")} ${al}`}>
          <h1 className="text-4xl font-semibold sm:text-5xl">{p.heading}</h1>
          {p.subheading && <p className={`mt-3 max-w-2xl text-lg text-neutral-200 ${mx}`}>{p.subheading}</p>}
          {ctas.length > 0 && (
            <div className={`mt-6 flex flex-wrap gap-3 ${jc}`}>
              {ctas.map((c, i) => (
                <Btn key={i} href={c.href} label={c.label} variant={c.style === "secondary" ? "outline-light" : "light"} />
              ))}
            </div>
          )}
        </div>
      </div>
    );
  },
};

const carouselSchema = blockSchema({
  heading: text(200, "Featured collection"),
  collectionSlug: slugField,
  limit: z.coerce.number().int().min(1).max(24).default(8),
});
type CarouselProps = z.output<typeof carouselSchema>;

const CollectionCarousel: BlockDef<CarouselProps> = {
  type: "CollectionCarousel",
  label: "Collection carousel",
  description: "Horizontally scrolling products from a collection.",
  category: "Commerce",
  icon: "carousel",
  legacyPad: "py-8",
  schema: carouselSchema,
  defaults: carouselSchema.parse({}),
  fields: [
    { name: "heading", label: "Heading", kind: "text", max: 200 },
    { name: "collectionSlug", label: "Collection", kind: "collection", required: true },
    { name: "limit", label: "Max products", kind: "number", min: 1, max: 24, default: 8 },
  ],
  render: (p, ctx) => {
    const items = (ctx.products[ctx.id] ?? []).slice(0, p.limit);
    if (!p.collectionSlug || !items.length) return null;
    return (
      <div className={box(ctx, "max-w-6xl")}>
        <div className="mb-4 flex items-end justify-between">
          <h2 className="text-2xl font-semibold">{p.heading}</h2>
          <Link href={`/collections/${p.collectionSlug}`} className="text-sm underline">
            View all
          </Link>
        </div>
        <div className="flex snap-x snap-mandatory gap-4 overflow-x-auto pb-2">
          {items.map((pr) => (
            <div key={pr.id} className="w-44 shrink-0 snap-start sm:w-56">
              <ProductCard product={pr} />
            </div>
          ))}
        </div>
      </div>
    );
  },
};

const testimonialSchema = blockSchema(
  {
    heading: text(200, "What customers say"),
    items: z
      .array(
        z.object({
          quote: text(600),
          name: text(100),
          role: text(100),
          avatar: imageSchema,
          rating: z.coerce.number().int().min(0).max(5).default(0),
        }),
      )
      .max(MAX_ITEMS, `At most ${MAX_ITEMS} testimonials`)
      .default([{ quote: "Love it!", name: "Happy customer", role: "", avatar: { url: "", alt: "" }, rating: 0 }]),
  },
  (o) => {
    if (Array.isArray(o.items)) {
      o.items = o.items.map((it) => {
        if (it && typeof it === "object" && !Array.isArray(it)) {
          const t = { ...(it as Record<string, unknown>) };
          if (t.name === undefined && t.author !== undefined) t.name = t.author;
          return t;
        }
        return it;
      });
    }
  },
);
type TestimonialProps = z.output<typeof testimonialSchema>;

const TestimonialGrid: BlockDef<TestimonialProps> = {
  type: "TestimonialGrid",
  label: "Testimonials",
  description: "Grid of customer quotes with optional avatar and star rating.",
  category: "Content",
  icon: "quote",
  legacyPad: "py-10",
  schema: testimonialSchema,
  defaults: testimonialSchema.parse({}),
  fields: [
    { name: "heading", label: "Heading", kind: "text", max: 200 },
    {
      name: "items",
      label: "Testimonials",
      kind: "items",
      maxItems: MAX_ITEMS,
      itemLabelField: "name",
      fields: [
        { name: "quote", label: "Quote", kind: "textarea", max: 600, required: true },
        { name: "name", label: "Name", kind: "text", max: 100 },
        { name: "role", label: "Role / location", kind: "text", max: 100 },
        { name: "avatar", label: "Avatar", kind: "image" },
        { name: "rating", label: "Rating (0 = none)", kind: "range", min: 0, max: 5, step: 1, default: 0 },
      ],
    },
  ],
  render: (p, ctx) => {
    const items = p.items.filter((i) => i.quote);
    if (!items.length) return null;
    return (
      <div className={box(ctx, "max-w-6xl")}>
        {p.heading && <h2 className="mb-6 text-center text-2xl font-semibold">{p.heading}</h2>}
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {items.map((t, i) => {
            const av = safeHref(t.avatar.url);
            return (
              <figure key={i} className="rounded-lg border border-current/15 p-5 text-left">
                {t.rating > 0 && (
                  <div className="mb-2 text-amber-500" role="img" aria-label={`${t.rating} out of 5 stars`}>
                    {"★".repeat(t.rating)}
                    <span className="text-neutral-300">{"★".repeat(5 - t.rating)}</span>
                  </div>
                )}
                <blockquote className="text-inherit">&ldquo;{t.quote}&rdquo;</blockquote>
                <figcaption className="mt-3 flex items-center gap-3 text-sm opacity-80">
                  {av && <img src={av} alt={t.avatar.alt} loading="lazy" className="h-9 w-9 rounded-full object-cover" />}
                  <span>
                    <span className="font-medium">{t.name}</span>
                    {t.role && <span> · {t.role}</span>}
                  </span>
                </figcaption>
              </figure>
            );
          })}
        </div>
      </div>
    );
  },
};

const richSchema = blockSchema({
  content: text(20000, "## Heading\n\nWrite something **bold**, *italic* or a [link](/products)."),
  width: z.enum(["narrow", "wide"]).default("narrow"),
});
type RichProps = z.output<typeof richSchema>;

const RichText: BlockDef<RichProps> = {
  type: "RichText",
  label: "Rich text",
  description: "Text with a safe markdown subset (headings, lists, bold, italic, links).",
  category: "Content",
  icon: "text",
  legacyPad: "py-8",
  schema: richSchema,
  defaults: richSchema.parse({}),
  fields: [
    {
      name: "content",
      label: "Content",
      kind: "markdown",
      max: 20000,
      help: "Supports # headings, - lists, **bold**, *italic*, [text](url). HTML is not allowed.",
    },
    { name: "width", label: "Text width", kind: "select", options: ["narrow", "wide"], default: "narrow" },
  ],
  render: (p, ctx) =>
    p.content ? (
      <div className={box(ctx, p.width === "wide" ? "max-w-6xl" : "max-w-3xl")}>
        <Markdown source={p.content} />
      </div>
    ) : null,
};

const videoSchema = blockSchema({
  heading: text(200),
  url: z
    .string()
    .trim()
    .max(2048)
    .refine((v) => v === "" || parseVideoUrl(v) !== null, "Use an https YouTube/Vimeo link or direct .mp4 URL")
    .default(""),
});
type VideoProps = z.output<typeof videoSchema>;

const VideoBanner: BlockDef<VideoProps> = {
  type: "VideoBanner",
  label: "Video banner",
  description: "YouTube, Vimeo or direct .mp4 video.",
  category: "Media",
  icon: "video",
  legacyPad: "py-8",
  schema: videoSchema,
  defaults: videoSchema.parse({}),
  fields: [
    { name: "heading", label: "Heading", kind: "text", max: 200 },
    { name: "url", label: "Video URL", kind: "text", max: 2048, help: "https YouTube / Vimeo link or direct .mp4" },
  ],
  render: (p, ctx) => {
    const v = p.url ? parseVideoUrl(p.url) : null;
    if (!v) return null;
    return (
      <div className={box(ctx, "max-w-5xl")}>
        {p.heading && <h2 className="mb-4 text-2xl font-semibold">{p.heading}</h2>}
        <div className="aspect-video w-full overflow-hidden rounded-lg bg-black">
          {v.kind === "mp4" ? (
            <video src={v.src} controls playsInline preload="metadata" className="h-full w-full" />
          ) : (
            <iframe
              src={v.src}
              title={p.heading || "Video"}
              loading="lazy"
              sandbox="allow-scripts allow-same-origin allow-presentation"
              allow="fullscreen; picture-in-picture"
              allowFullScreen
              referrerPolicy="strict-origin-when-cross-origin"
              className="h-full w-full border-0"
            />
          )}
        </div>
      </div>
    );
  },
};

const gridSchema = blockSchema({
  heading: text(200, "Shop products"),
  collectionSlug: slugField,
  limit: z.coerce.number().int().min(1).max(48).default(8),
  columns: z.enum(["2", "3", "4"]).default("4"),
});
type GridProps = z.output<typeof gridSchema>;
const COLS = { "2": "sm:grid-cols-2", "3": "sm:grid-cols-3", "4": "sm:grid-cols-3 lg:grid-cols-4" } as const;

const ProductGrid: BlockDef<GridProps> = {
  type: "ProductGrid",
  label: "Product grid",
  description: "Grid of products from a collection, or the newest products if no collection is set.",
  category: "Commerce",
  icon: "grid",
  legacyPad: "py-8",
  schema: gridSchema,
  defaults: gridSchema.parse({}),
  fields: [
    { name: "heading", label: "Heading", kind: "text", max: 200 },
    { name: "collectionSlug", label: "Collection (optional)", kind: "collection", help: "Leave empty for newest products" },
    { name: "limit", label: "Max products", kind: "number", min: 1, max: 48, default: 8 },
    { name: "columns", label: "Columns", kind: "select", options: ["2", "3", "4"], default: "4" },
  ],
  render: (p, ctx) => {
    const items = (ctx.products[ctx.id] ?? []).slice(0, p.limit);
    if (!items.length) return null;
    return (
      <div className={box(ctx, "max-w-6xl")}>
        {p.heading && <h2 className="mb-4 text-2xl font-semibold">{p.heading}</h2>}
        <div className={`grid grid-cols-2 gap-4 ${COLS[p.columns]}`}>
          {items.map((pr) => (
            <ProductCard key={pr.id} product={pr} />
          ))}
        </div>
      </div>
    );
  },
};

const imgTextSchema = blockSchema(
  {
    image: imageSchema,
    heading: text(200, "Our story"),
    body: text(5000),
    link: linkSchema,
    side: z.enum(["left", "right"]).default("left"),
    aspect: z.enum(["1:1", "4:3", "3:2", "16:9", "21:9", "3:4", "9:16"]).default("4:3"),
    imageFit: z.enum(["cover", "contain", "fill"]).default("cover"),
    focalPoint: focalPointSchema,
  },
  (o) => {
    migrateImage(o, "imageUrl", "imageAlt", "image");
    migrateLink(o, "ctaLabel", "ctaHref", "link");
    if (o.side === undefined && o.imagePosition !== undefined) o.side = o.imagePosition;
  },
);
type ImgTextProps = z.output<typeof imgTextSchema>;

const ImageWithText: BlockDef<ImgTextProps> = {
  type: "ImageWithText",
  label: "Image with text",
  description: "Image beside a heading, text and optional button.",
  category: "Content",
  icon: "image-text",
  legacyPad: "py-10",
  schema: imgTextSchema,
  defaults: imgTextSchema.parse({}),
  fields: [
    { name: "image", label: "Image", kind: "image" },
    { name: "heading", label: "Heading", kind: "text", max: 200 },
    { name: "body", label: "Body", kind: "markdown", max: 5000 },
    { name: "link", label: "Button", kind: "link" },
    { name: "side", label: "Image side", kind: "select", options: ["left", "right"], default: "left" },
    { name: "aspect", label: "Image shape", kind: "select", options: ["1:1", "4:3", "3:2", "16:9", "21:9", "3:4", "9:16"], default: "4:3" },
    { name: "imageFit", label: "Image fit", kind: "select", options: ["cover", "contain", "fill"], default: "cover" },
    { name: "focalPoint", label: "Image focal point", kind: "focalPoint" },
  ],
  render: (p, ctx) => {
    const img = safeHref(p.image.url);
    const href = safeHref(p.link.href);
    return (
      <div className={`grid items-center gap-8 md:grid-cols-2 ${box(ctx, "max-w-6xl")}`}>
        <div className={p.side === "right" ? "md:order-2" : ""}>
          {img ? (
            <img
              {...responsive(img, "(min-width: 768px) 50vw, 100vw")}
              alt={p.image.alt}
              loading="lazy"
              className="w-full rounded-lg"
              style={{ aspectRatio: ASPECT_CSS[p.aspect], objectFit: p.imageFit, objectPosition: objectPos(p.focalPoint) }}
            />
          ) : (
            <div className="w-full rounded-lg bg-neutral-100" style={{ aspectRatio: ASPECT_CSS[p.aspect] }} aria-hidden />
          )}
        </div>
        <div>
          {p.heading && <h2 className="text-2xl font-semibold">{p.heading}</h2>}
          {p.body && <Markdown source={p.body} className="mt-3 opacity-80" />}
          {p.link.label && href && (
            <div className="mt-5">
              <Btn href={href} label={p.link.label} variant="dark" />
            </div>
          )}
        </div>
      </div>
    );
  },
};

const spacerSchema = blockSchema({ height: z.coerce.number().int().min(8).max(240).default(48) });
type SpacerProps = z.output<typeof spacerSchema>;

const Spacer: BlockDef<SpacerProps> = {
  type: "Spacer",
  label: "Spacer",
  description: "Vertical whitespace.",
  category: "Layout",
  icon: "spacer",
  legacyPad: "py-0",
  schema: spacerSchema,
  defaults: spacerSchema.parse({}),
  fields: [{ name: "height", label: "Height (px)", kind: "range", min: 8, max: 240, step: 8, default: 48 }],
  render: (p) => <div style={{ height: p.height }} aria-hidden />,
};

/* ----- new blocks ----- */

const GAL_COLS = { "2": "grid-cols-2", "3": "grid-cols-2 md:grid-cols-3", "4": "grid-cols-2 md:grid-cols-4" } as const;

const gallerySchema = blockSchema({
  heading: text(200),
  images: imageListSchema,
  columns: z.enum(["2", "3", "4"]).default("3"),
  aspect: z.enum(["1:1", "4:3", "3:2", "16:9", "21:9", "3:4", "9:16", "auto"]).default("4:3"),
  imageFit: z.enum(["cover", "contain", "fill"]).default("cover"),
  focalPoint: focalPointSchema,
});
type GalleryProps = z.output<typeof gallerySchema>;

const ImageGallery: BlockDef<GalleryProps> = {
  type: "ImageGallery",
  label: "Image gallery",
  description: "Simple responsive grid of images with optional captions and links.",
  category: "Media",
  icon: "gallery",
  legacyPad: "py-8",
  schema: gallerySchema,
  defaults: gallerySchema.parse({}),
  fields: [
    { name: "heading", label: "Heading", kind: "text", max: 200 },
    { name: "images", label: "Images", kind: "imageList", maxItems: MAX_IMAGES },
    { name: "columns", label: "Columns", kind: "select", options: ["2", "3", "4"], default: "3" },
    { name: "aspect", label: "Image shape", kind: "select", options: ["1:1", "4:3", "3:2", "16:9", "21:9", "3:4", "9:16", "auto"], default: "4:3" },
    { name: "imageFit", label: "Image fit", kind: "select", options: ["cover", "contain", "fill"], default: "cover" },
    { name: "focalPoint", label: "Image focal point", kind: "focalPoint" },
  ],
  render: (p, ctx) => {
    const imgs = p.images.filter((i) => safeHref(i.url));
    if (!imgs.length) return null;
    return (
      <div className={box(ctx, "max-w-6xl")}>
        {p.heading && <h2 className="mb-4 text-2xl font-semibold">{p.heading}</h2>}
        <div className={`grid gap-3 ${GAL_COLS[p.columns]}`}>
          {imgs.map((im, i) => {
            const href = safeHref(im.href);
            const fig = (
              <figure>
                <img
                  {...responsive(safeHref(im.url)!, "(min-width: 768px) 33vw, 100vw")}
                  alt={im.alt}
                  loading="lazy"
                  className="w-full rounded-lg"
                  style={{ aspectRatio: ASPECT_CSS[p.aspect], objectFit: p.imageFit, objectPosition: objectPos(p.focalPoint) }}
                />
                {im.caption && <figcaption className="mt-1 text-sm opacity-70">{im.caption}</figcaption>}
              </figure>
            );
            return href ? (
              <Link key={i} href={href}>
                {fig}
              </Link>
            ) : (
              <div key={i}>{fig}</div>
            );
          })}
        </div>
      </div>
    );
  },
};

const FEAT_COLS = { "2": "sm:grid-cols-2", "3": "sm:grid-cols-2 lg:grid-cols-3", "4": "sm:grid-cols-2 lg:grid-cols-4" } as const;

const featureSchema = blockSchema({
  heading: text(200, "Why shop with us"),
  columns: z.enum(["2", "3", "4"]).default("3"),
  items: z
    .array(z.object({ icon: z.enum(FEATURE_ICONS as [string, ...string[]]).default("check"), title: text(100), text: text(400) }))
    .max(MAX_ITEMS, `At most ${MAX_ITEMS} features`)
    .default([
      { icon: "truck", title: "Fast delivery", text: "Quick shipping on every order." },
      { icon: "shield", title: "Secure checkout", text: "Your payment details stay protected." },
      { icon: "refresh", title: "Easy returns", text: "Changed your mind? No problem." },
    ]),
});
type FeatureProps = z.output<typeof featureSchema>;

const FeatureGrid: BlockDef<FeatureProps> = {
  type: "FeatureGrid",
  label: "Feature grid",
  description: "Icon, title and short text cards.",
  category: "Content",
  icon: "features",
  legacyPad: "py-10",
  schema: featureSchema,
  defaults: featureSchema.parse({}),
  fields: [
    { name: "heading", label: "Heading", kind: "text", max: 200 },
    { name: "columns", label: "Columns", kind: "select", options: ["2", "3", "4"], default: "3" },
    {
      name: "items",
      label: "Features",
      kind: "items",
      maxItems: MAX_ITEMS,
      itemLabelField: "title",
      fields: [
        { name: "icon", label: "Icon", kind: "select", options: FEATURE_ICONS, default: "check" },
        { name: "title", label: "Title", kind: "text", max: 100, required: true },
        { name: "text", label: "Text", kind: "textarea", max: 400 },
      ],
    },
  ],
  render: (p, ctx) => {
    const items = p.items.filter((i) => i.title || i.text);
    if (!items.length) return null;
    return (
      <div className={box(ctx, "max-w-6xl")}>
        {p.heading && <h2 className="mb-6 text-center text-2xl font-semibold">{p.heading}</h2>}
        <div className={`grid gap-6 ${FEAT_COLS[p.columns]}`}>
          {items.map((it, i) => (
            <div key={i} className="rounded-lg border border-current/15 p-5 text-left">
              <FeatureIconSvg name={it.icon} className="h-7 w-7" />
              {it.title && <h3 className="mt-3 font-semibold">{it.title}</h3>}
              {it.text && <p className="mt-1 text-sm opacity-80">{it.text}</p>}
            </div>
          ))}
        </div>
      </div>
    );
  },
};

const faqSchema = blockSchema({
  heading: text(200, "Frequently asked questions"),
  items: z
    .array(z.object({ question: text(300), answer: text(5000) }))
    .max(MAX_ITEMS * 3, `At most ${MAX_ITEMS * 3} questions`)
    .default([{ question: "What is your return policy?", answer: "You can return items within **30 days**." }]),
});
type FaqProps = z.output<typeof faqSchema>;

const FAQ: BlockDef<FaqProps> = {
  type: "FAQ",
  label: "FAQ",
  description: "Expandable questions and answers.",
  category: "Content",
  icon: "faq",
  legacyPad: "py-10",
  schema: faqSchema,
  defaults: faqSchema.parse({}),
  fields: [
    { name: "heading", label: "Heading", kind: "text", max: 200 },
    {
      name: "items",
      label: "Questions",
      kind: "items",
      maxItems: MAX_ITEMS * 3,
      itemLabelField: "question",
      fields: [
        { name: "question", label: "Question", kind: "text", max: 300, required: true },
        { name: "answer", label: "Answer", kind: "markdown", max: 5000 },
      ],
    },
  ],
  render: (p, ctx) => {
    const items = p.items.filter((i) => i.question);
    if (!items.length) return null;
    return (
      <div className={box(ctx, "max-w-3xl")}>
        {p.heading && <h2 className="mb-6 text-center text-2xl font-semibold">{p.heading}</h2>}
        <div className="divide-y divide-current/15 rounded-lg border border-current/15 text-left">
          {items.map((it, i) => (
            <details key={i} className="group px-4 py-3">
              <summary className="cursor-pointer list-none font-medium marker:content-none">
                <span className="flex items-center justify-between gap-3">
                  {it.question}
                  <span aria-hidden className="transition-transform group-open:rotate-45">
                    +
                  </span>
                </span>
              </summary>
              {it.answer && <Markdown source={it.answer} className="mt-2 opacity-80" />}
            </details>
          ))}
        </div>
      </div>
    );
  },
};

const CTA_TONE = {
  dark: { wrap: "bg-neutral-900 text-white", primary: "light", secondary: "outline-light" },
  light: { wrap: "bg-neutral-100 text-neutral-900", primary: "dark", secondary: "outline-dark" },
  accent: { wrap: "bg-[var(--theme-primary,#0f5c4d)] text-white", primary: "light", secondary: "outline-light" },
} as const;

const ctaSchema = blockSchema({
  heading: text(200, "Ready to get started?"),
  text: text(600),
  primary: linkSchema,
  secondary: linkSchema,
  tone: z.enum(["dark", "light", "accent"]).default("dark"),
});
type CtaProps = z.output<typeof ctaSchema>;

const CallToAction: BlockDef<CtaProps> = {
  type: "CallToAction",
  label: "Call to action",
  description: "Highlighted panel with headline, text and up to two buttons.",
  category: "Hero",
  icon: "megaphone",
  legacyPad: "py-8",
  schema: ctaSchema,
  defaults: ctaSchema.parse({}),
  fields: [
    { name: "heading", label: "Headline", kind: "text", max: 200 },
    { name: "text", label: "Text", kind: "textarea", max: 600 },
    { name: "primary", label: "Primary button", kind: "link" },
    { name: "secondary", label: "Secondary button", kind: "link" },
    { name: "tone", label: "Panel color", kind: "select", options: ["dark", "light", "accent"], default: "dark" },
  ],
  render: (p, ctx) => {
    const t = CTA_TONE[p.tone];
    const h1 = safeHref(p.primary.href);
    const h2 = safeHref(p.secondary.href);
    return (
      <div className={box(ctx, "max-w-6xl")}>
        <div className={`rounded-2xl px-6 py-12 text-center ${t.wrap}`}>
          {p.heading && <h2 className="text-3xl font-semibold">{p.heading}</h2>}
          {p.text && <p className="mx-auto mt-3 max-w-2xl opacity-90">{p.text}</p>}
          {((p.primary.label && h1) || (p.secondary.label && h2)) && (
            <div className="mt-6 flex flex-wrap justify-center gap-3">
              {p.primary.label && h1 && <Btn href={h1} label={p.primary.label} variant={t.primary} />}
              {p.secondary.label && h2 && <Btn href={h2} label={p.secondary.label} variant={t.secondary} />}
            </div>
          )}
        </div>
      </div>
    );
  },
};

const COLS_N = { 1: "", 2: "md:grid-cols-2", 3: "md:grid-cols-3" } as const;

const columnsSchema = blockSchema({
  heading: text(200),
  items: z
    .array(z.object({ content: text(5000) }))
    .max(3, "At most 3 columns")
    .default([{ content: "### Column one\n\nSome text." }, { content: "### Column two\n\nSome text." }]),
});
type ColumnsProps = z.output<typeof columnsSchema>;

const Columns: BlockDef<ColumnsProps> = {
  type: "Columns",
  label: "Columns",
  description: "Two or three side-by-side text columns.",
  category: "Layout",
  icon: "columns",
  legacyPad: "py-8",
  schema: columnsSchema,
  defaults: columnsSchema.parse({}),
  fields: [
    { name: "heading", label: "Heading", kind: "text", max: 200 },
    {
      name: "items",
      label: "Columns",
      kind: "items",
      minItems: 2,
      maxItems: 3,
      itemLabelField: "content",
      fields: [{ name: "content", label: "Content", kind: "markdown", max: 5000 }],
    },
  ],
  render: (p, ctx) => {
    const items = p.items.filter((i) => i.content);
    if (!items.length) return null;
    const n = Math.min(3, Math.max(1, items.length)) as 1 | 2 | 3;
    return (
      <div className={box(ctx, "max-w-6xl")}>
        {p.heading && <h2 className="mb-6 text-2xl font-semibold">{p.heading}</h2>}
        <div className={`grid gap-8 text-left ${COLS_N[n]}`}>
          {items.map((it, i) => (
            <Markdown key={i} source={it.content} />
          ))}
        </div>
      </div>
    );
  },
};

const BAR = {
  dark: "bg-neutral-900 text-white",
  accent: "bg-[var(--theme-primary,#0f5c4d)] text-white",
  light: "bg-neutral-100 text-neutral-900",
  success: "bg-emerald-600 text-white",
} as const;

const barSchema = blockSchema({
  text: text(200, "Free shipping on orders over 999"),
  link: linkSchema,
  color: z.enum(["dark", "accent", "light", "success"]).default("dark"),
});
type BarProps = z.output<typeof barSchema>;

const AnnouncementBar: BlockDef<BarProps> = {
  type: "AnnouncementBar",
  label: "Announcement bar",
  description: "Slim one-line banner with optional link.",
  category: "Layout",
  icon: "bell",
  legacyPad: "py-0",
  schema: barSchema,
  defaults: barSchema.parse({}),
  fields: [
    { name: "text", label: "Text", kind: "text", max: 200, required: true },
    { name: "link", label: "Link", kind: "link" },
    { name: "color", label: "Color", kind: "select", options: ["dark", "accent", "light", "success"], default: "dark" },
  ],
  render: (p) => {
    if (!p.text) return null;
    const href = safeHref(p.link.href);
    return (
      <div className={`px-6 py-2 text-center text-sm ${BAR[p.color]}`}>
        {p.text}
        {href && (
          <Link href={href} className="ml-2 font-medium underline">
            {p.link.label || "Learn more"}
          </Link>
        )}
      </div>
    );
  },
};

/* ---------- custom code (sandboxed iframe; authoring requires pages:code, enforced in lib/pages/actions.ts) ---------- */

const customCodeSchema = blockSchema({
  html: z.string().max(100_000).default(""),
  css: z.string().max(50_000).default(""),
  js: z.string().max(50_000).default(""),
  heightMode: z.enum(["auto", "fixed"]).default("auto"),
  height: z.coerce.number().int().min(100).max(2000).default(400),
  label: z.string().trim().max(60).default(""),
});
type CustomCodeProps = z.output<typeof customCodeSchema>;

const CustomCode: BlockDef<CustomCodeProps> = {
  type: "CustomCode",
  label: "Custom code",
  description: "Your own HTML, CSS and JavaScript in an isolated sandbox. Requires the pages:code permission.",
  category: "Layout",
  icon: "code",
  legacyPad: "py-0",
  schema: customCodeSchema,
  defaults: customCodeSchema.parse({}),
  fields: [
    { name: "label", label: "Layer name", kind: "text", max: 60, help: "Shown in the layers list only." },
    { name: "code", label: "Code", kind: "code" },
    {
      name: "heightMode",
      label: "Height",
      kind: "select",
      options: ["auto", "fixed"],
      optionLabels: { auto: "Fit content", fixed: "Fixed (px)" },
      default: "auto",
    },
    { name: "height", label: "Fixed height (px)", kind: "number", min: 100, max: 2000, step: 10, default: 400, showWhen: { field: "heightMode", equals: "fixed" } },
  ],
  render: (p, ctx) => {
    if (!p.html.trim() && !p.css.trim() && !p.js.trim()) return null;
    return (
      <div className={ctx.width === "full" ? "w-full" : box(ctx, "max-w-6xl")}>
        <CustomCodeFrame html={p.html} css={p.css} js={p.js} heightMode={p.heightMode} height={p.height} title={p.label || "Custom code"} />
      </div>
    );
  },
};

/* ---------- registry ---------- */

export const BLOCK_REGISTRY: Record<string, BlockDef<never>> = {
  AnnouncementBar,
  HeroBanner,
  CallToAction,
  CollectionCarousel,
  ProductGrid,
  TestimonialGrid,
  FeatureGrid,
  FAQ,
  RichText,
  ImageWithText,
  Columns,
  ImageGallery,
  VideoBanner,
  Spacer,
  CustomCode,
  // v2 builder blocks
  Section,
  Image: ImageBlock,
  Heading,
  Text: TextBlock,
  Button: ButtonBlock,
  Divider,
  Video: VideoBlock,
  // advanced sections
  StatsCounters,
  PricingTable,
  LogoCloud,
  TeamMembers,
  Timeline,
  ComparisonTable,
  NewsletterSignup,
  Accordion: AccordionBlock,
  ProductSpotlight,
  BlogPostsGrid,
  ContactMap,
  ContactForm: ContactFormBlock,
  VideoTextSplit,
  TrustBadges,
  BenefitsStrip,
  CountdownTimer,
  MarqueeTicker,
  Tabs: TabsBlock,
  BeforeAfter,
  ImageHotspots,
  SocialFeed,
  TestimonialSlider,
  CouponBanner,
} as unknown as Record<string, BlockDef<never>>;

export const BLOCK_TYPES = Object.keys(BLOCK_REGISTRY);
/** Block types whose renderer needs product data resolved server-side. */
export const DATA_BLOCK_TYPES = ["CollectionCarousel", "ProductGrid"] as const;

export function getBlockDef(type: string): BlockDef<Record<string, unknown>> | undefined {
  return Object.hasOwn(BLOCK_REGISTRY, type)
    ? (BLOCK_REGISTRY[type] as unknown as BlockDef<Record<string, unknown>>)
    : undefined;
}

/** Block definitions grouped for a block picker, in BLOCK_CATEGORIES order (empty categories omitted). */
export function getBlockDefsByCategory(): { category: BlockCategory; blocks: BlockDef<Record<string, unknown>>[] }[] {
  return BLOCK_CATEGORIES.map((category) => ({
    category,
    blocks: BLOCK_TYPES.map((t) => getBlockDef(t)!).filter((d) => d.category === category),
  })).filter((g) => g.blocks.length > 0);
}

/** Parse props with the block's schema; null if unknown type or invalid. */
export function parseBlockProps(type: string, props: unknown): Record<string, unknown> | null {
  const def = getBlockDef(type);
  if (!def) return null;
  const r = def.schema.safeParse(props ?? {});
  return r.success ? r.data : null;
}

/** New block with default props and a fresh id; containers start with an empty `children` array. */
export function newBlock(type: string): Block | null {
  const def = getBlockDef(type);
  if (!def) return null;
  const b: Block = { id: newId(), type, props: structuredClone(def.defaults) };
  if (isContainerType(type)) b.children = [];
  return b;
}

/** Short human summary of a block for the layer list. */
export function describeBlock(block: { type: string; props: Record<string, unknown> }): string {
  const def = getBlockDef(block.type);
  const label = def?.label ?? `Unknown (${block.type})`;
  const p = block.props ?? {};
  if (block.type === "Spacer") return `${label} ${String(p.height ?? "")}px`;
  const first = (v: unknown): string => (typeof v === "string" ? v : "");
  if (block.type === "CustomCode" || block.type === "Section") {
    const name = first(p.label).trim();
    return name.length > 48 ? `${name.slice(0, 47)}…` : name || label;
  }
  const items = Array.isArray(p.items) ? (p.items as Record<string, unknown>[]) : [];
  const it0 = items[0] && typeof items[0] === "object" ? items[0] : {};
  const img = p.image && typeof p.image === "object" ? (p.image as Record<string, unknown>) : {};
  const raw =
    first(p.heading) ||
    first(p.text) ||
    first(p.content) ||
    first(p.body) ||
    first(p.label) ||
    first(p.caption) ||
    first(it0.question) ||
    first(it0.title) ||
    first(it0.quote) ||
    first(it0.content) ||
    first(p.collectionSlug) ||
    (block.type === "Image" ? first(img.alt) : "");
  const clean = raw.replace(/[#*_`>[\]()]/g, "").replace(/\s+/g, " ").trim();
  if (!clean) return label;
  return clean.length > 48 ? `${clean.slice(0, 47)}…` : clean;
}

/* ---------- renderer ---------- */

/** Wrapper <section> for one block: legacy v1 style classes (lookup tables only) + the v2 scoped class/inline values. */
function BlockSection({
  style,
  legacyPad,
  depth,
  cls,
  inline,
  animated,
  once,
  children,
  blockId,
  blockType,
  editing,
}: {
  blockId: string;
  blockType: string;
  editing: boolean;
  style?: StyleProps;
  legacyPad: string;
  depth: number;
  cls: string | null;
  inline: CSSProperties;
  animated: boolean;
  once: boolean;
  children: ReactNode;
}) {
  const legacy = legacyStyleClasses(style, depth > 0 ? "" : legacyPad);
  const classes = [...legacy.classes, cls ?? "", depth > 0 ? "min-w-0" : ""].filter(Boolean).join(" ");
  const css = legacy.css || Object.keys(inline).length ? { ...legacy.css, ...inline } : undefined;
  const id = style?.anchorId && /^[A-Za-z][A-Za-z0-9_-]{0,63}$/.test(style.anchorId) ? style.anchorId : undefined;
  if (editing) {
    // Editor canvas: expose ids so the page editor can map DOM nodes to blocks; no entrance animation (content must stay visible).
    return (
      <section id={id} className={classes} style={css} data-block-id={blockId} data-block-type={blockType}>
        {children}
      </section>
    );
  }
  if (animated) {
    return (
      <AnimatedSection id={id} className={classes} style={css} once={once}>
        {children}
      </AnimatedSection>
    );
  }
  return (
    <section id={id} className={classes} style={css}>
      {children}
    </section>
  );
}

function renderBlocks(blocks: Block[], ctx: RenderCtx, depth: number, editing: boolean): ReactNode[] {
  const out: ReactNode[] = [];
  for (const b of blocks) {
    if (depth >= MAX_DEPTH) break;
    out.push(<BlockNode key={b.id} block={b} ctx={ctx} depth={depth} editing={editing} />);
  }
  return out;
}

/**
 * One block (and its subtree). Memoized on the block object: the editor's tree is immutable (path-copy), so editing
 * one block re-renders only that block and its ancestors, not every sibling (zod parse + render of 150 blocks per keystroke).
 */
const BlockNode = memo(function BlockNode({ block: b, ctx, depth, editing }: { block: Block; ctx: RenderCtx; depth: number; editing: boolean }) {
  const def = getBlockDef(b.type);
  if (!def) return null;
  const props = parseBlockProps(b.type, b.props);
  if (!props) return null;
  const style = props.style as StyleProps | undefined;
  const isContainer = isContainerType(b.type);
  const kids = isContainer && b.children?.length ? renderBlocks(b.children.slice(0, MAX_CHILDREN), ctx, depth + 1, editing) : [];
  const styles = buildBlockStyles(b.id, style, isContainer && def.inner ? def.inner(props as never) : undefined);
  const final = def.render(props, {
    ...ctx,
    id: b.id,
    width: style?.width ?? "contained",
    depth,
    childNodes: kids.length ? <>{kids}</> : null,
    innerClass: styles.className ? innerClass(styles.className) : null,
    editing,
  });
  if (!final) return null;
  return (
    <BlockSection
      blockId={b.id}
      blockType={b.type}
      editing={editing}
      style={style}
      legacyPad={def.legacyPad}
      depth={depth}
      cls={styles.className}
      inline={styles.inline}
      animated={styles.animated}
      once={styles.animationOnce}
    >
      {styles.css ? <style>{styles.css}</style> : null}
      {final}
    </BlockSection>
  );
});

/**
 * Renders blocks recursively (containers render their children inside their layout). Unknown or invalid blocks are
 * skipped silently. Pure/presentational: safe in client and server. `editing` shows placeholders for empty containers.
 */
export function BlockRenderer({ blocks, ctx, editing = false }: { blocks: Block[]; ctx: RenderCtx; editing?: boolean }) {
  return <>{renderBlocks(blocks, ctx, 0, editing)}</>;
}

export { MAX_IMAGES, MAX_ITEMS, MAX_CHILDREN, MAX_DEPTH, MAX_TOTAL_BLOCKS, flatten };
