/* eslint-disable @next/next/no-img-element -- media hosts are admin-configured */
import Link from "next/link";
import { z } from "zod";
import { box, colorStyle, objectPos, type BlockDef } from "./block-utils";
import { FEATURE_ICONS, FeatureIconSvg } from "./icons";
import { Markdown } from "./markdown";
import { isSafeUrl, optionalUrlField, safeHref } from "./safe";
import { ASPECT_CSS, ASPECT_RATIOS, blockSchema, focalPointSchema, imageSchema, optColor, text } from "./shared";
import type { InnerLayout } from "./style-css";

const ALIGN3 = ["left", "center", "right"] as const;
const FLEX_JUSTIFY: Record<string, string> = { left: "justify-start", center: "justify-center", right: "justify-end" };
const TEXT_ALIGN_CLS: Record<string, string> = { inherit: "", left: "text-left", center: "text-center", right: "text-right" };
const clampN = (n: number, min: number, max: number) => Math.min(max, Math.max(min, Math.round(Number.isFinite(n) ? n : min)));

/* ---------- Section (container) ---------- */

const sectionSchema = blockSchema({
  label: text(60),
  layout: z.enum(["stack", "columns", "grid"]).default("stack"),
  columns: z.number().int().min(2).max(4).default(2),
  gap: z.number().int().min(0).max(120).default(16),
  alignItems: z.enum(["start", "center", "end", "stretch"]).default("stretch"),
  justify: z.enum(["start", "center", "end", "between", "around"]).default("start"),
  direction: z.enum(["column", "row"]).default("column"),
  wrap: z.boolean().default(false),
  equalHeight: z.boolean().default(true),
  minItemWidth: z.number().int().min(120).max(600).default(240),
});
type SectionProps = z.output<typeof sectionSchema>;

export const sectionInner = (p: SectionProps): InnerLayout => ({
  kind: p.layout,
  columns: p.columns,
  gap: p.gap,
  alignItems: p.alignItems,
  justify: p.justify,
  direction: p.direction,
  wrap: p.wrap,
  equalHeight: p.equalHeight,
  minItemWidth: p.minItemWidth,
});

export const Section: BlockDef<SectionProps> = {
  type: "Section",
  label: "Section",
  description: "Container that lays out other blocks in a stack, columns or a grid. Nest up to 3 levels.",
  category: "Layout",
  icon: "section",
  legacyPad: "py-0",
  schema: sectionSchema,
  defaults: sectionSchema.parse({}),
  inner: sectionInner,
  fields: [
    { name: "label", label: "Layer name", kind: "text", max: 60, help: "Shown in the layers list only." },
    {
      name: "layout",
      label: "Layout",
      kind: "select",
      options: ["stack", "columns", "grid"],
      optionLabels: { stack: "Stack (flex)", columns: "Columns", grid: "Auto grid" },
      default: "stack",
    },
    { name: "columns", label: "Columns", kind: "range", min: 2, max: 4, step: 1, default: 2, showWhen: { field: "layout", equals: "columns" } },
    { name: "minItemWidth", label: "Min item width (px)", kind: "range", min: 120, max: 600, step: 10, default: 240, showWhen: { field: "layout", equals: "grid" } },
    { name: "direction", label: "Direction", kind: "select", options: ["column", "row"], default: "column", showWhen: { field: "layout", equals: "stack" } },
    { name: "wrap", label: "Wrap items", kind: "boolean", default: false, showWhen: { field: "layout", equals: "stack" } },
    { name: "gap", label: "Gap (px)", kind: "range", min: 0, max: 120, step: 4, default: 16 },
    { name: "alignItems", label: "Align items", kind: "select", options: ["start", "center", "end", "stretch"], default: "stretch" },
    {
      name: "justify",
      label: "Justify",
      kind: "select",
      options: ["start", "center", "end", "between", "around"],
      default: "start",
      showWhen: { field: "layout", equals: "stack" },
    },
    { name: "equalHeight", label: "Equal height", kind: "boolean", default: true, help: "Columns / grid: stretch items to the row height." },
  ],
  render: (p, ctx) => {
    if (!ctx.childNodes) {
      if (!ctx.editing) return null;
      return (
        <div className={`${box(ctx, "max-w-6xl")} py-6`}>
          <div className="rounded border border-dashed border-current/15 p-4 text-center text-sm text-neutral-500">Empty section: add blocks inside</div>
        </div>
      );
    }
    return (
      <div className={box(ctx, "max-w-6xl")}>
        <div className={ctx.innerClass ?? undefined}>{ctx.childNodes}</div>
      </div>
    );
  },
};

/* ---------- Image ---------- */

const imageBlockSchema = blockSchema({
  image: imageSchema,
  widthMode: z.enum(["auto", "px", "percent"]).default("auto"),
  width: z.number().int().min(1).max(2000).default(100),
  heightMode: z.enum(["auto", "px", "aspect"]).default("auto"),
  height: z.number().int().min(20).max(2000).default(400),
  aspect: z.enum(ASPECT_RATIOS).default("4:3"),
  objectFit: z.enum(["cover", "contain", "fill"]).default("cover"),
  focalPoint: focalPointSchema,
  borderRadius: z.number().int().min(0).max(64).default(0),
  link: z.object({ href: optionalUrlField }).default({ href: "" }),
  caption: text(300),
  lazy: z.boolean().default(true),
  align: z.enum(ALIGN3).default("center"),
  hoverZoom: z.boolean().default(false),
});
type ImageProps = z.output<typeof imageBlockSchema>;

export const ImageBlock: BlockDef<ImageProps> = {
  type: "Image",
  label: "Image",
  description: "Single image with size, aspect ratio, focal point, link and caption.",
  category: "Media",
  icon: "image",
  legacyPad: "py-4",
  schema: imageBlockSchema,
  defaults: imageBlockSchema.parse({}),
  fields: [
    { name: "image", label: "Image", kind: "image" },
    { name: "widthMode", label: "Width", kind: "select", options: ["auto", "px", "percent"], optionLabels: { auto: "Full width", px: "Fixed (px)", percent: "Percent" }, default: "auto" },
    { name: "width", label: "Width value", kind: "number", min: 1, max: 2000, default: 100, help: "Pixels, or percent (1-100) in percent mode." },
    { name: "heightMode", label: "Height", kind: "select", options: ["auto", "px", "aspect"], optionLabels: { auto: "Natural", px: "Fixed (px)", aspect: "Aspect ratio" }, default: "auto" },
    { name: "height", label: "Height (px)", kind: "number", min: 20, max: 2000, default: 400, showWhen: { field: "heightMode", equals: "px" } },
    { name: "aspect", label: "Aspect ratio", kind: "select", options: ASPECT_RATIOS, default: "4:3", showWhen: { field: "heightMode", equals: "aspect" } },
    { name: "objectFit", label: "Fit", kind: "select", options: ["cover", "contain", "fill"], default: "cover" },
    { name: "focalPoint", label: "Focal point", kind: "focalPoint", help: "Which part of the image stays visible when cropped (x, y in %)." },
    { name: "borderRadius", label: "Corner radius (px)", kind: "range", min: 0, max: 64, step: 1, default: 0 },
    { name: "align", label: "Alignment", kind: "select", options: ALIGN3, default: "center" },
    { name: "link", label: "Link", kind: "url", help: "Optional. Stored as link.href." },
    { name: "caption", label: "Caption", kind: "text", max: 300 },
    { name: "lazy", label: "Lazy load", kind: "boolean", default: true },
    { name: "hoverZoom", label: "Zoom on hover", kind: "boolean", default: false },
  ],
  render: (p, ctx) => {
    const src = safeHref(p.image.url);
    if (!src) return null;
    const href = safeHref(p.link.href);
    const w = p.widthMode === "px" ? `${clampN(p.width, 1, 2000)}px` : p.widthMode === "percent" ? `${clampN(p.width, 1, 100)}%` : undefined;
    const fig = (
      <figure className={`group m-0 max-w-full overflow-hidden ${w ? "" : "w-full"}`} style={{ width: w, borderRadius: p.borderRadius ? clampN(p.borderRadius, 0, 64) : undefined }}>
        <img
          src={src}
          alt={p.image.alt}
          loading={p.lazy ? "lazy" : "eager"}
          className={`block w-full ${p.hoverZoom ? "transition-transform duration-300 group-hover:scale-105" : ""}`}
          style={{
            objectFit: p.objectFit,
            objectPosition: objectPos(p.focalPoint),
            height: p.heightMode === "px" ? `${clampN(p.height, 20, 2000)}px` : p.heightMode === "aspect" ? "auto" : undefined,
            aspectRatio: p.heightMode === "aspect" ? ASPECT_CSS[p.aspect] : undefined,
          }}
        />
        {p.caption && <figcaption className="mt-2 text-sm opacity-70">{p.caption}</figcaption>}
      </figure>
    );
    return (
      <div className={box(ctx, "max-w-6xl")}>
        <div className={`flex ${FLEX_JUSTIFY[p.align]}`}>
          {href ? (
            <Link href={href} className="block max-w-full" style={{ width: w }}>
              {fig}
            </Link>
          ) : (
            fig
          )}
        </div>
      </div>
    );
  },
};

/* ---------- Heading ---------- */

const HEADING_TAGS = { h1: "h1", h2: "h2", h3: "h3", h4: "h4", h5: "h5", h6: "h6" } as const;
const HEADING_AUTO: Record<string, string> = {
  h1: "text-[2.25em]",
  h2: "text-[1.875em]",
  h3: "text-[1.5em]",
  h4: "text-[1.25em]",
  h5: "text-[1.125em]",
  h6: "text-[1em]",
};
const HEADING_SIZE: Record<string, string> = {
  sm: "text-[1.125em]",
  md: "text-[1.5em]",
  lg: "text-[1.875em]",
  xl: "text-[2.25em]",
  "2xl": "text-[3em]",
  "3xl": "text-[3.75em]",
  "4xl": "text-[5em]",
};
const WEIGHT: Record<string, string> = { normal: "font-normal", medium: "font-medium", semibold: "font-semibold", bold: "font-bold", extrabold: "font-extrabold" };

const headingSchema = blockSchema({
  text: text(500, "Your heading"),
  level: z.enum(["h1", "h2", "h3", "h4", "h5", "h6"]).default("h2"),
  size: z.enum(["auto", "sm", "md", "lg", "xl", "2xl", "3xl", "4xl"]).default("auto"),
  weight: z.enum(["normal", "medium", "semibold", "bold", "extrabold"]).default("semibold"),
  color: optColor,
  align: z.enum(["inherit", "left", "center", "right"]).default("inherit"),
});
type HeadingProps = z.output<typeof headingSchema>;

export const Heading: BlockDef<HeadingProps> = {
  type: "Heading",
  label: "Heading",
  description: "Semantic heading (h1-h6) with size, weight, color and alignment.",
  category: "Content",
  icon: "heading",
  legacyPad: "py-4",
  schema: headingSchema,
  defaults: headingSchema.parse({}),
  fields: [
    { name: "text", label: "Text", kind: "text", max: 500, required: true, inline: true },
    { name: "level", label: "Heading level", kind: "select", options: ["h1", "h2", "h3", "h4", "h5", "h6"], default: "h2", help: "Semantic tag for SEO / accessibility." },
    { name: "size", label: "Size", kind: "select", options: ["auto", "sm", "md", "lg", "xl", "2xl", "3xl", "4xl"], optionLabels: { auto: "Match level" }, default: "auto" },
    { name: "weight", label: "Weight", kind: "select", options: ["normal", "medium", "semibold", "bold", "extrabold"], default: "semibold" },
    { name: "color", label: "Color", kind: "color", help: "Hex or theme color (primary, secondary, accent, background, text, muted). Empty = inherit." },
    { name: "align", label: "Alignment", kind: "select", options: ["inherit", "left", "center", "right"], default: "inherit" },
  ],
  render: (p, ctx) => {
    if (!p.text) return null;
    const Tag = HEADING_TAGS[p.level];
    const size = p.size === "auto" ? HEADING_AUTO[p.level] : (HEADING_SIZE[p.size] ?? HEADING_AUTO[p.level]);
    return (
      <div className={box(ctx, "max-w-6xl")}>
        <Tag className={`${size} ${WEIGHT[p.weight]} ${p.size === "4xl" ? "leading-[1.02]" : "leading-tight"} ${TEXT_ALIGN_CLS[p.align]}`} style={{ color: colorStyle(p.color) }}>
          {p.text}
        </Tag>
      </div>
    );
  },
};

/* ---------- Text ---------- */

const TEXT_SIZE: Record<string, string> = { sm: "text-[0.875em]", md: "text-[1em]", lg: "text-[1.125em]", xl: "text-[1.25em]" };

const textBlockSchema = blockSchema({
  content: text(20000, "Write something **bold**, *italic* or a [link](/products)."),
  align: z.enum(["inherit", "left", "center", "right"]).default("inherit"),
  size: z.enum(["sm", "md", "lg", "xl"]).default("md"),
  color: optColor,
  width: z.enum(["narrow", "wide"]).default("wide"),
});
type TextProps = z.output<typeof textBlockSchema>;

export const TextBlock: BlockDef<TextProps> = {
  type: "Text",
  label: "Text",
  description: "Paragraph text with a safe markdown subset.",
  category: "Content",
  icon: "text-block",
  legacyPad: "py-4",
  schema: textBlockSchema,
  defaults: textBlockSchema.parse({}),
  fields: [
    { name: "content", label: "Content", kind: "markdown", max: 20000, help: "Supports **bold**, *italic*, lists and [text](url). HTML is not allowed." },
    { name: "size", label: "Size", kind: "select", options: ["sm", "md", "lg", "xl"], default: "md" },
    { name: "align", label: "Alignment", kind: "select", options: ["inherit", "left", "center", "right"], default: "inherit" },
    { name: "color", label: "Color", kind: "color", help: "Hex or theme color. Empty = inherit." },
    { name: "width", label: "Text width", kind: "select", options: ["narrow", "wide"], default: "wide" },
  ],
  render: (p, ctx) =>
    p.content ? (
      <div className={`${box(ctx, p.width === "narrow" ? "max-w-3xl" : "max-w-6xl")}`}>
        <div className={`${TEXT_SIZE[p.size]} ${TEXT_ALIGN_CLS[p.align]}`} style={{ color: colorStyle(p.color) }}>
          <Markdown source={p.content} />
        </div>
      </div>
    ) : null,
};

/* ---------- Button ---------- */

const BTN_STYLE: Record<string, string> = {
  primary: "bg-[color:var(--theme-primary,#0f5c4d)] text-white hover:opacity-90",
  secondary: "bg-[color:var(--theme-secondary,#171717)] text-white hover:opacity-90",
  outline: "border border-[color:var(--theme-primary,#0f5c4d)] text-brand hover:bg-current/8",
  ghost: "text-brand hover:bg-current/8",
  light: "bg-white text-neutral-900 hover:bg-neutral-200",
};
const BTN_SIZE: Record<string, string> = { sm: "px-3 py-1.5 text-sm", md: "px-5 py-2.5 text-sm", lg: "px-7 py-3.5 text-base" };

const buttonSchema = blockSchema({
  label: text(60, "Shop now"),
  link: optionalUrlField.default("/products"),
  buttonStyle: z.enum(["primary", "secondary", "outline", "ghost", "light"]).default("primary"),
  size: z.enum(["sm", "md", "lg"]).default("md"),
  fullWidth: z.boolean().default(false),
  icon: z.enum(["", ...FEATURE_ICONS] as [string, ...string[]]).default(""),
  iconPosition: z.enum(["left", "right"]).default("left"),
  align: z.enum(ALIGN3).default("left"),
});
type ButtonProps = z.output<typeof buttonSchema>;

export const ButtonBlock: BlockDef<ButtonProps> = {
  type: "Button",
  label: "Button",
  description: "Link button with theme styles, sizes and an optional icon.",
  category: "Content",
  icon: "button",
  legacyPad: "py-4",
  schema: buttonSchema,
  defaults: buttonSchema.parse({}),
  fields: [
    { name: "label", label: "Label", kind: "text", max: 60, required: true, inline: true },
    { name: "link", label: "Link", kind: "url" },
    { name: "buttonStyle", label: "Style", kind: "select", options: ["primary", "secondary", "outline", "ghost", "light"], default: "primary" },
    { name: "size", label: "Size", kind: "select", options: ["sm", "md", "lg"], default: "md" },
    { name: "fullWidth", label: "Full width", kind: "boolean", default: false },
    { name: "icon", label: "Icon", kind: "select", options: ["", ...FEATURE_ICONS], optionLabels: { "": "None" }, default: "" },
    { name: "iconPosition", label: "Icon position", kind: "select", options: ["left", "right"], default: "left", showWhen: { field: "fullWidth", equals: false } },
    { name: "align", label: "Alignment", kind: "select", options: ALIGN3, default: "left" },
  ],
  render: (p, ctx) => {
    const href = safeHref(p.link);
    if (!p.label || !href) return null;
    const icon = p.icon ? <FeatureIconSvg name={p.icon} className="h-4 w-4" /> : null;
    return (
      <div className={box(ctx, "max-w-6xl")}>
        <div className={`flex ${FLEX_JUSTIFY[p.align]}`}>
          <Link
            href={href}
            className={`inline-flex items-center justify-center gap-2 rounded-[var(--theme-btn-radius,0.375rem)] font-medium transition ${BTN_STYLE[p.buttonStyle]} ${BTN_SIZE[p.size]} ${p.fullWidth ? "w-full" : ""}`}
          >
            {p.iconPosition === "left" && icon}
            {p.label}
            {p.iconPosition === "right" && icon}
          </Link>
        </div>
      </div>
    );
  },
};

/* ---------- Divider ---------- */

const LINE_STYLE: Record<string, string> = { solid: "solid", dashed: "dashed", dotted: "dotted", double: "double" };

const dividerSchema = blockSchema({
  lineStyle: z.enum(["solid", "dashed", "dotted", "double"]).default("solid"),
  thickness: z.number().int().min(1).max(12).default(1),
  color: optColor,
  width: z.number().int().min(10).max(100).default(100),
  align: z.enum(ALIGN3).default("center"),
});
type DividerProps = z.output<typeof dividerSchema>;

export const Divider: BlockDef<DividerProps> = {
  type: "Divider",
  label: "Divider",
  description: "Horizontal line with style, thickness, color and width.",
  category: "Layout",
  icon: "divider",
  legacyPad: "py-4",
  schema: dividerSchema,
  defaults: dividerSchema.parse({}),
  fields: [
    { name: "lineStyle", label: "Line style", kind: "select", options: ["solid", "dashed", "dotted", "double"], default: "solid" },
    { name: "thickness", label: "Thickness (px)", kind: "range", min: 1, max: 12, step: 1, default: 1 },
    { name: "color", label: "Color", kind: "color", help: "Hex or theme color. Empty = light gray." },
    { name: "width", label: "Width (%)", kind: "range", min: 10, max: 100, step: 5, default: 100 },
    { name: "align", label: "Alignment", kind: "select", options: ALIGN3, default: "center" },
  ],
  render: (p, ctx) => (
    <div className={box(ctx, "max-w-6xl")}>
      <div className={`flex ${FLEX_JUSTIFY[p.align]}`}>
        <hr
          className="m-0 border-0"
          style={{
            width: `${clampN(p.width, 10, 100)}%`,
            borderTopWidth: `${clampN(p.thickness, 1, 12)}px`,
            borderTopStyle: (LINE_STYLE[p.lineStyle] ?? "solid") as "solid",
            borderTopColor: colorStyle(p.color) ?? "#e5e5e5",
          }}
        />
      </div>
    </div>
  ),
};

/* ---------- Video (uploaded file) ---------- */

const VIDEO_FILE_RE = /\.(?:mp4|webm)$/i;
/** "" or a same-site path (e.g. /uploads/x.mp4) or https URL whose path ends in .mp4 / .webm. */
export function isVideoFileUrl(v: string): boolean {
  if (v === "") return true;
  if (!isSafeUrl(v)) return false;
  if (!(v.startsWith("/") || v.startsWith("https://"))) return false;
  try {
    return VIDEO_FILE_RE.test(new URL(v, "https://placeholder.invalid").pathname);
  } catch {
    return false;
  }
}

const videoFileSchema = blockSchema({
  src: z.string().trim().max(2048).refine(isVideoFileUrl, "Use an uploaded /uploads file or https URL ending in .mp4 or .webm").default(""),
  poster: optionalUrlField,
  controls: z.boolean().default(true),
  autoplay: z.boolean().default(false),
  muted: z.boolean().default(false),
  loop: z.boolean().default(false),
  aspect: z.enum(["16:9", "4:3", "1:1", "21:9", "9:16"]).default("16:9"),
  objectFit: z.enum(["cover", "contain"]).default("contain"),
  borderRadius: z.number().int().min(0).max(64).default(0),
});
type VideoFileProps = z.output<typeof videoFileSchema>;

export const VideoBlock: BlockDef<VideoFileProps> = {
  type: "Video",
  label: "Video",
  description: "Uploaded MP4 / WebM video with poster and playback options.",
  category: "Media",
  icon: "video",
  legacyPad: "py-4",
  schema: videoFileSchema,
  defaults: videoFileSchema.parse({}),
  fields: [
    { name: "src", label: "Video file", kind: "text", max: 2048, help: "Upload an .mp4 / .webm to the media library and paste its URL, or an https URL." },
    { name: "poster", label: "Poster image", kind: "url" },
    { name: "controls", label: "Show controls", kind: "boolean", default: true },
    { name: "autoplay", label: "Autoplay (muted)", kind: "boolean", default: false },
    { name: "muted", label: "Muted", kind: "boolean", default: false },
    { name: "loop", label: "Loop", kind: "boolean", default: false },
    { name: "aspect", label: "Aspect ratio", kind: "select", options: ["16:9", "4:3", "1:1", "21:9", "9:16"], default: "16:9" },
    { name: "objectFit", label: "Fit", kind: "select", options: ["contain", "cover"], default: "contain" },
    { name: "borderRadius", label: "Corner radius (px)", kind: "range", min: 0, max: 64, step: 1, default: 0 },
  ],
  render: (p, ctx) => {
    const src = safeHref(p.src);
    if (!src || !isVideoFileUrl(p.src)) return null;
    const poster = safeHref(p.poster) ?? undefined;
    return (
      <div className={box(ctx, "max-w-5xl")}>
        <video
          src={src}
          poster={poster}
          controls={p.controls}
          autoPlay={p.autoplay}
          muted={p.muted || p.autoplay}
          loop={p.loop}
          playsInline
          preload="metadata"
          className="block w-full bg-black"
          style={{
            aspectRatio: ASPECT_CSS[p.aspect],
            objectFit: p.objectFit,
            borderRadius: p.borderRadius ? clampN(p.borderRadius, 0, 64) : undefined,
          }}
        />
      </div>
    );
  },
};
