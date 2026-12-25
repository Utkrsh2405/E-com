import { heading, n, text, type Props } from "@/components/blocks/starters/helpers";
import type { Block } from "@/components/blocks/tree";
import type { HeroLayout, HomeSection, Surface, TemplateSpec } from "./types";

/**
 * Section builders for the store templates. Every section sets its own background and text color with theme tokens, so it
 * reads the same in the shop's light and dark mode and follows any color the merchant changes in the Theme panel.
 */
export const art = (t: TemplateSpec, name: "hero" | "wide" | "story" | "a" | "b" | "c") => `/theme/templates/${t.id}/${name}.svg`;

const surface: Record<Surface, { background: Props; textColor: string }> = {
  paper: { background: { type: "color", color: "background" }, textColor: "text" },
  tint: { background: { type: "color", color: "muted" }, textColor: "text" },
  deep: { background: { type: "color", color: "secondary" }, textColor: "#ffffff" },
  pop: { background: { type: "color", color: "primary" }, textColor: "#ffffff" },
};
const isDark = (s: Surface) => s === "deep" || s === "pop";

/** Padding (top, bottom) that shrinks on phones. */
const pads = (top: number, bottom = top, side?: number) => ({
  spacing: { paddingTop: top, paddingBottom: bottom, ...(side === undefined ? {} : { paddingLeft: side, paddingRight: side }) },
});
const small = (top: number, bottom = top, side?: number, more: Props = {}) => ({
  mobile: { spacing: { paddingTop: Math.round(top * 0.62), paddingBottom: Math.round(bottom * 0.62), ...(side === undefined ? {} : { paddingLeft: Math.min(side, 24), paddingRight: Math.min(side, 24) }) }, ...more },
});

/** Full-width stack on a surface. */
export const band = (s: Surface, kids: Block[], o: { top?: number; bottom?: number; gap?: number; label: string; props?: Props; style?: Props }): Block =>
  n("Section", { layout: "stack", gap: o.gap ?? 24, alignItems: "stretch", label: o.label, ...o.props, style: { ...pads(o.top ?? 88, o.bottom ?? o.top ?? 88), ...surface[s], responsive: small(o.top ?? 88, o.bottom ?? o.top ?? 88), ...o.style } }, kids);

/** Full-width columns on a surface; one column on phones. */
export const cols = (s: Surface, count: number, kids: Block[], o: { top?: number; bottom?: number; gap?: number; align?: string; label: string; style?: Props }): Block =>
  n(
    "Section",
    {
      layout: "columns",
      columns: count,
      gap: o.gap ?? 56,
      alignItems: o.align ?? "center",
      equalHeight: o.align === "stretch",
      label: o.label,
      style: { ...pads(o.top ?? 88, o.bottom ?? o.top ?? 88), ...surface[s], responsive: { tablet: { columns: count > 2 ? 3 : 1 }, mobile: { ...small(o.top ?? 88, o.bottom ?? o.top ?? 88).mobile, columns: 1, gap: Math.min(o.gap ?? 56, 32) } }, ...o.style },
    },
    kids,
  );

const stack = (kids: Block[], o: { gap?: number; align?: string; justify?: string; label?: string; style?: Props } = {}): Block =>
  n("Section", { layout: "stack", gap: o.gap ?? 20, alignItems: o.align ?? "stretch", justify: o.justify ?? "start", label: o.label ?? "Text", ...(o.style ? { style: o.style } : {}) }, kids);
const row = (kids: Block[], justify = "center") => n("Section", { layout: "stack", direction: "row", wrap: true, gap: 12, alignItems: "center", justify, label: "Buttons" }, kids);

/** Big type that shrinks on phones. */
export const title = (t: string, level: "h1" | "h2" | "h3", size: "xl" | "2xl" | "3xl" | "4xl", align = "inherit"): Block => {
  const phone = { xl: 80, "2xl": 74, "3xl": 66, "4xl": 54 }[size];
  return heading(t, level, { size, align, weight: size === "4xl" ? "bold" : "semibold", style: { responsive: { tablet: { fontScale: Math.min(100, phone + 20) }, mobile: { fontScale: phone } } } });
};
const body = (t: string, extra: Props = {}) => text(t, { size: "lg", ...extra });
export const btn = (label: string, link: string, s: Surface, extra: Props = {}) => n("Button", { label, link, size: "lg", buttonStyle: isDark(s) ? "light" : "primary", ...extra });
export const pic = (t: TemplateSpec, name: Parameters<typeof art>[1], alt: string, extra: Props = {}) =>
  n("Image", { image: { url: art(t, name), alt }, heightMode: "aspect", aspect: "1:1", borderRadius: t.round, ...extra });

const names = (t: TemplateSpec) => t.copy.tiles.map(([x]) => x.toLowerCase());
const heroAlt = (t: TemplateSpec) => `Illustration: ${names(t).join(", ")}`;
/** The wide picture, full width, joined to the section above it. */
export const wide = (t: TemplateSpec, height = 480): Block =>
  n("Image", {
    image: { url: art(t, "wide"), alt: heroAlt(t) },
    heightMode: "px",
    height,
    focalPoint: { x: 50, y: 88 },
    lazy: false,
    style: { width: "full", spacing: { paddingTop: 0, paddingBottom: 0, paddingLeft: 0, paddingRight: 0 }, background: { type: "color", color: t.wide } },
  });
export const onWide = (t: TemplateSpec) => ({ background: { type: "color", color: t.wide }, textColor: "text" });

const HERO: Record<HeroLayout, (t: TemplateSpec) => Block[]> = {
  split: (t) => [
    cols("paper", 2, [stack([title(t.copy.hero.title, "h1", "3xl"), body(t.copy.hero.text), btn(t.copy.hero.cta, "/products", "paper")], { gap: 24 }), pic(t, "hero", heroAlt(t), { lazy: false })], { top: 64, label: "Hero" }),
  ],
  flip: (t) => [
    cols("tint", 2, [pic(t, "hero", heroAlt(t), { lazy: false }), stack([title(t.copy.hero.title, "h1", "3xl"), body(t.copy.hero.text), btn(t.copy.hero.cta, "/products", "tint")], { gap: 24 })], { top: 64, label: "Hero" }),
  ],
  stage: (t) => [
    band("paper", [title(t.copy.hero.title, "h1", "4xl", "center"), body(t.copy.hero.text, { align: "center", width: "narrow" }), row([btn(t.copy.hero.cta, "/products", "paper")])], { top: 80, bottom: 8, label: "Hero", style: onWide(t) }),
    wide(t, 520),
  ],
  panel: (t) => [
    cols(
      "pop",
      2,
      [
        stack([title(t.copy.hero.title, "h1", "3xl"), body(t.copy.hero.text), btn(t.copy.hero.cta, "/products", "pop")], { gap: 24, style: { ...pads(72, 72, 72), verticalAlign: "center", responsive: small(72, 72, 24) } }),
        n("Image", { image: { url: art(t, "hero"), alt: heroAlt(t) }, heightMode: "aspect", aspect: "1:1", lazy: false }),
      ],
      { top: 0, gap: 0, label: "Hero", style: { width: "full", spacing: { paddingTop: 0, paddingBottom: 0, paddingLeft: 0, paddingRight: 0 }, responsive: { tablet: { columns: 1 }, mobile: { columns: 1, gap: 0 } } } },
    ),
  ],
  bento: (t) => [
    cols(
      "paper",
      2,
      [
        stack([title(t.copy.hero.title, "h1", "3xl"), body(t.copy.hero.text), btn(t.copy.hero.cta, "/products", "deep")], {
          gap: 24,
          style: { ...pads(48, 48, 48), verticalAlign: "bottom", ...surface.deep, border: { width: 0, style: "solid", color: "secondary", radius: t.round }, responsive: small(48, 48, 24) },
        }),
        pic(t, "hero", heroAlt(t), { lazy: false }),
      ],
      { top: 24, bottom: 16, gap: 16, align: "stretch", label: "Hero" },
    ),
  ],
  type: (t) => [
    band("tint", [title(t.copy.hero.title, "h1", "4xl")], { top: 88, bottom: 24, label: "Hero title" }),
    cols("tint", 2, [body(t.copy.hero.text), btn(t.copy.hero.cta, "/products", "tint")], { top: 0, bottom: 56, label: "Hero text" }),
  ],
};
export const hero = (t: TemplateSpec) => HERO[t.hero](t);

/** Three pictured product areas. */
function tiles(t: TemplateSpec, look: string): Block[] {
  const items = t.copy.tiles.map(([name, line], i) => {
    const file = (["a", "b", "c"] as const)[i];
    const image = pic(t, file, `Illustration of ${name.toLowerCase()}`, { link: { href: "/products" }, hoverZoom: true, ...(look === "bleed" ? { borderRadius: 0 } : {}) });
    const words = [heading(name, "h3", { size: "md" }), text(line)];
    if (look === "plain") return stack([image, ...words], { gap: 10, label: name });
    const inner = { spacing: { paddingLeft: 22, paddingRight: 22 } };
    return stack([image, { ...words[0], props: { ...words[0].props, style: inner } }, { ...words[1], props: { ...words[1].props, style: { spacing: { ...inner.spacing, paddingBottom: 24 } } } }], {
      gap: 8,
      label: name,
      style: { background: { type: "color", color: look === "cards" ? "muted" : "background" }, textColor: "text", ...(look === "cards" ? { border: { width: 0, style: "solid", color: "muted", radius: t.round } } : {}) },
    });
  });
  if (look === "bleed") return [cols("paper", 3, items, { top: 0, gap: 0, align: "stretch", label: t.copy.tilesTitle, style: { width: "full", spacing: { paddingTop: 0, paddingBottom: 0, paddingLeft: 0, paddingRight: 0 }, responsive: { tablet: { columns: 3 }, mobile: { columns: 1, gap: 0 } } } })];
  return [band("paper", [title(t.copy.tilesTitle, "h2", "2xl")], { top: 88, bottom: 32, label: "Title" }), cols("paper", 3, items, { top: 0, bottom: 88, gap: 24, align: "stretch", label: t.copy.tilesTitle })];
}

export const story = (t: TemplateSpec, s: Surface, flip: boolean, words = t.copy.story, link: [string, string] = ["Read our story", "/pages/about"]) => {
  const image = pic(t, "story", heroAlt(t), { aspect: "4:3" });
  const copy = stack([title(words.title, "h2", "2xl"), body(words.text), btn(link[0], link[1], s, { size: "md" })], { gap: 20 });
  return cols(s, 2, flip ? [copy, image] : [image, copy], { label: "Story" });
};

export const say = (t: TemplateSpec, s: Surface, words = t.copy.say) => band(s, [title(words, "h2", "3xl", "center")], { top: 112, label: "Statement", style: { maxWidth: "none" } });

export const steps = (s: Surface, heading2: string, items: [string, string][]): Block[] => [
  band(s, [title(heading2, "h2", "2xl")], { bottom: 32, label: "Title" }),
  cols(s, items.length, items.map(([a, b], i) => stack([heading(String(i + 1), "h3", { size: "2xl", weight: "bold", style: {} }), heading(a, "h4", { size: "md" }), text(b)], { gap: 8, label: a, style: { border: { width: 0, style: "solid", color: "muted", radius: 0 } } })), { top: 0, bottom: 88, gap: 40, align: "stretch", label: heading2 }),
];

/** Only things this shop software really does. */
export const PERKS: [icon: string, title: string, text: string][] = [
  ["shield", "Secure checkout", "Your payment details are handled safely."],
  ["package", "Order tracking", "Follow every order from your account."],
  ["refresh", "Online returns", "Start a return in a few clicks."],
  ["heart", "Wishlist", "Save what you love for later."],
];
export const perks = (s: Surface) => band(s, [n("BenefitsStrip", { items: PERKS.map(([icon, t, x]) => ({ icon, title: t, text: x })) })], { top: 40, label: "Good to know" });

const products = (t: TemplateSpec, s: Surface) =>
  band(s, [title(t.copy.productsTitle, "h2", "2xl"), n("ProductGrid", { heading: "", columns: "4", limit: 8 }), btn("See everything", "/products", s, { size: "md", align: "center" })], { gap: 32, label: "Products" });

/** Dots sit on the two objects drawn in story.svg (object b on the left, a on the right). */
const look = (t: TemplateSpec, s: Surface) => {
  const [a, b] = t.copy.tiles;
  return band(s, [title(t.copy.lookTitle, "h2", "2xl", "center"), n("ImageHotspots", { heading: "", image: { url: art(t, "story"), alt: heroAlt(t) }, aspect: "4:3", spots: [{ x: 36, y: 76, title: b[0], text: b[1], href: "/products" }, { x: 68, y: 72, title: a[0], text: a[1], href: "/products" }] })], { gap: 32, label: "Shop the look" });
};

export const faqList = (items: [string, string][], maxWidth?: number) => n("FAQ", { heading: "", ...(maxWidth ? { style: { maxWidth } } : {}), items: items.map(([question, answer]) => ({ question, answer })) });
const faq = (t: TemplateSpec, s: Surface) =>
  cols(s, 2, [stack([title("Questions, answered", "h2", "2xl"), body("The things people ask before they order. The rest is on the help page."), btn("All questions", "/pages/faq", s, { size: "md" })]), faqList(t.copy.faq)], { align: "start", label: "Questions" });

export const news = (t: TemplateSpec, s: Surface) =>
  band(s, [title(t.copy.news.title, "h2", "2xl", "center"), body(t.copy.news.text, { align: "center" }), n("NewsletterSignup", { heading: "", text: "", buttonLabel: "Sign up", consent: "", tone: "plain", buttonLook: isDark(s) ? "light" : "brand" })], { top: 80, gap: 12, label: "Newsletter" });

export const close = (t: TemplateSpec, s: Surface, words: { title: string; text: string; cta: string } = t.copy.close, href = "/products") =>
  band(s, [title(words.title, "h2", "3xl", "center"), body(words.text, { align: "center", width: "narrow" }), row([btn(words.cta, href, s)])], { top: 104, label: "Closing" });

export function section(t: TemplateSpec, key: HomeSection): Block[] {
  const [kind, opt] = key.split(":") as [string, string];
  const s = opt as Surface;
  switch (kind) {
    case "ticker":
      return [n("MarqueeTicker", { tone: opt, speed: 45, items: t.copy.ticker.map((x) => ({ text: x, href: "" })) })];
    case "tiles":
      return tiles(t, opt);
    case "products":
      return [products(t, s)];
    case "story":
      return [story(t, s, false)];
    case "storyflip":
      return [story(t, s, true)];
    case "say":
      return [say(t, s)];
    case "steps":
      return steps(s, t.copy.stepsTitle, t.copy.steps);
    case "look":
      return [look(t, s)];
    case "perks":
      return [perks(s)];
    case "faq":
      return [faq(t, s)];
    case "news":
      return [news(t, s)];
    case "close":
      return [close(t, s)];
    default:
      throw new Error(`Unknown section ${key}`);
  }
}

export { stack, body, row };
