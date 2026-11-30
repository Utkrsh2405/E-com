/**
 * Shared builders for starter designs. Pure data (client + server safe). Every call returns blocks with fresh ids.
 * Colors use theme tokens so theme presets restyle starters automatically. Never emits CustomCode blocks.
 */
import { newId, type Block } from "../tree";

export type Props = Record<string, unknown>;

export const IMG = (name: string) => `/theme/placeholders/${name}.svg`;

export const n = (type: string, props: Props = {}, children?: Block[]): Block => {
  const b: Block = { id: newId(), type, props };
  if (type === "Section") b.children = children ?? [];
  else if (children) b.children = children;
  return b;
};

export const heading = (text: string, level = "h2", extra: Props = {}) => n("Heading", { text, level, ...extra });
export const text = (content: string, extra: Props = {}) => n("Text", { content, ...extra });
export const button = (label: string, link: string, extra: Props = {}) => n("Button", { label, link, ...extra });
export const image = (name: string, alt: string, extra: Props = {}) => n("Image", { image: { url: IMG(name), alt }, aspect: "4:3", ...extra });
export const spacer = (height = 32) => n("Spacer", { height });
export const divider = (extra: Props = {}) => n("Divider", extra);

export const pad = (top: number, bottom = top) => ({
  spacing: { paddingTop: top, paddingBottom: bottom },
  responsive: { mobile: { spacing: { paddingTop: Math.round(top * 0.6), paddingBottom: Math.round(bottom * 0.6) } } },
});

type Bg = "primary" | "secondary" | "accent" | "background" | "muted" | "none";

/** Full-width coloured band with a stack of children. bg is a theme token; text flips to the background color on dark bands. */
export function band(bg: Bg, children: Block[], top = 72, extra: Props = {}): Block {
  const dark = bg === "primary" || bg === "secondary";
  const style: Props = {
    ...pad(top),
    ...(bg !== "none" ? { background: { type: "color", color: bg } } : {}),
    ...(dark ? { textColor: "background" } : {}),
  };
  return n("Section", { layout: "stack", gap: 16, alignItems: "stretch", label: "Section", ...extra, style }, children);
}

/** Grid of cards (collapses on tablet and mobile). */
export function cards(items: Block[], columns = 3): Block {
  return n(
    "Section",
    { layout: "columns", columns, gap: 24, alignItems: "stretch", label: "Cards", style: { responsive: { tablet: { columns: columns > 2 ? 2 : 1 }, mobile: { columns: 1 } } } },
    items,
  );
}

/** A single soft card on the muted color. */
export const card = (children: Block[]): Block =>
  n(
    "Section",
    {
      layout: "stack",
      gap: 10,
      label: "Card",
      style: {
        spacing: { paddingTop: 24, paddingRight: 24, paddingBottom: 24, paddingLeft: 24 },
        background: { type: "color", color: "muted" },
        border: { width: 0, style: "solid", color: "muted", radius: 12 },
      },
    },
    children,
  );

export const hero = (o: {
  heading: string;
  sub: string;
  img: string;
  alt: string;
  ctas: [string, string][];
  align?: "left" | "center" | "right";
  height?: "small" | "medium" | "large";
  overlay?: number;
}): Block =>
  n("HeroBanner", {
    heading: o.heading,
    subheading: o.sub,
    image: { url: IMG(o.img), alt: o.alt },
    overlay: o.overlay ?? 35,
    align: o.align ?? "center",
    height: o.height ?? "large",
    ctas: o.ctas.map(([label, href], i) => ({ label, href, style: i === 0 ? "primary" : "secondary" })),
  });

export const announce = (t: string, link = "/products", color = "dark") => n("AnnouncementBar", { text: t, link: { label: "Shop now", href: link }, color });

export const features = (title: string, items: [string, string, string][], cols = 3) =>
  n("FeatureGrid", { heading: title, columns: String(cols), items: items.map(([icon, t, x]) => ({ icon, title: t, text: x })) });

export const testimonials = (title: string, items: [string, string, string][]) =>
  n("TestimonialGrid", { heading: title, items: items.map(([quote, name, role]) => ({ quote, name, role, rating: 5, avatar: { url: "", alt: "" } })) });

export const faq = (title: string, items: [string, string][]) => n("FAQ", { heading: title, items: items.map(([question, answer]) => ({ question, answer })) });

export const cta = (title: string, sub: string, primary: [string, string], secondary?: [string, string], tone = "dark") =>
  n("CallToAction", {
    heading: title,
    text: sub,
    primary: { label: primary[0], href: primary[1] },
    secondary: secondary ? { label: secondary[0], href: secondary[1] } : { label: "", href: "" },
    tone,
  });

export const gallery = (title: string, imgs: [string, string][], cols = 3, aspect = "1:1") =>
  n("ImageGallery", { heading: title, columns: String(cols), aspect, images: imgs.map(([name, alt]) => ({ url: IMG(name), alt, caption: "", href: "" })) });

export const imageText = (o: { img: string; alt: string; title: string; body: string; link?: [string, string]; side?: "left" | "right"; aspect?: string }) =>
  n("ImageWithText", {
    image: { url: IMG(o.img), alt: o.alt },
    heading: o.title,
    body: o.body,
    link: o.link ? { label: o.link[0], href: o.link[1] } : { label: "", href: "" },
    side: o.side ?? "left",
    aspect: o.aspect ?? "4:3",
  });

export const products = (title: string, cols: "2" | "3" | "4" = "4", limit = 8) => n("ProductGrid", { heading: title, columns: cols, limit });
export const carousel = (title: string, limit = 8) => n("CollectionCarousel", { heading: title, limit });
export const columns = (title: string, items: string[]) => n("Columns", { heading: title, items: items.map((content) => ({ content })) });
export const video = (title: string) => n("VideoBanner", { heading: title, url: "" });
