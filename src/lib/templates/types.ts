import type { Block } from "@/components/blocks/tree";
import type { ThemeSettings } from "@/lib/pages/theme-shared";
import type { HeaderConfig } from "@/lib/site/header-schema";

export const TEMPLATE_PAGES = ["home", "about", "contact", "faq", "shipping-returns"] as const;
export type TemplatePage = (typeof TEMPLATE_PAGES)[number];
export const PAGE_LABEL: Record<TemplatePage, string> = { home: "Home", about: "About", contact: "Contact", faq: "FAQ", "shipping-returns": "Shipping & returns" };

export const TEMPLATE_GROUPS = ["Fashion", "Home & garden", "Food & drink", "Beauty & wellness", "Sport & outdoors", "Tech & music", "Family & gifts"] as const;
export type TemplateGroup = (typeof TEMPLATE_GROUPS)[number];

export type HeroLayout = "split" | "flip" | "stage" | "panel" | "bento" | "type";
export type Surface = "paper" | "tint" | "deep" | "pop";
/** One home page section, in order: "<kind>" or "<kind>:<option>". */
export type HomeSection =
  | `ticker:${"accent" | "dark" | "light"}`
  | `tiles:${"cards" | "plain" | "bleed"}`
  | `products:${Surface}`
  | `story:${Surface}`
  | `storyflip:${Surface}`
  | `say:${Surface}`
  | `steps:${Surface}`
  | `look:${Surface}`
  | `perks:${Surface}`
  | `faq:${Surface}`
  | `news:${Surface}`
  | `close:${Surface}`;

/** The words of a template. No reviews, numbers, people or promises: a shop has to be able to publish this as it is. */
export type TemplateCopy = {
  hero: { title: string; text: string; cta: string };
  ticker: string[];
  tilesTitle: string;
  /** The three pictured things, in the order of the artwork (a, b, c). */
  tiles: [name: string, line: string][];
  productsTitle: string;
  story: { title: string; text: string };
  say: string;
  stepsTitle: string;
  steps: [title: string, text: string][];
  lookTitle: string;
  faq: [question: string, answer: string][];
  news: { title: string; text: string };
  close: { title: string; text: string; cta: string };
  about: { title: string; intro: string; bodyTitle: string; body: string[]; valuesTitle: string; values: [title: string, text: string][] };
  contact: { title: string; text: string };
};

export type TemplateSpec = {
  id: string;
  name: string;
  /** What the shop sells, e.g. "Women's fashion". */
  sells: string;
  group: TemplateGroup;
  summary: string;
  theme: ThemeSettings;
  /** Background of the wide artwork, so it blends with the section above it. */
  wide: string;
  /** True when the template's own background is dark. */
  dark: boolean;
  /** Corner radius of pictures and cards. */
  round: number;
  header: { layout: HeaderConfig["layout"]; menuPosition: HeaderConfig["menuPosition"]; style: Partial<HeaderConfig["style"]> };
  hero: HeroLayout;
  home: HomeSection[];
  about: "a" | "b" | "c";
  contact: "a" | "b" | "c";
  help: "a" | "b";
  copy: TemplateCopy;
};

export type StoreTemplate = TemplateSpec & { build: (page: TemplatePage) => Block[] };
