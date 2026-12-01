import { flatten, type Block } from "@/components/blocks/tree";
import { friendlyName } from "@/components/blocks/simple-meta";
import { HEX_RE } from "@/components/blocks/shared";
import type { ThemeToken } from "@/lib/pages/theme-shared";
import { contrastRatio } from "../panels/contrast";

export type Tip = { id: string; blockId: string | null; message: string };
type Colors = Record<ThemeToken, string>;

const isObj = (v: unknown): v is Record<string, unknown> => !!v && typeof v === "object" && !Array.isArray(v);
const str = (v: unknown) => (typeof v === "string" ? v : "");

/** Resolve a hex or theme-token value to hex, else null. */
function toHex(v: unknown, colors: Colors): string | null {
  if (typeof v !== "string") return null;
  if (HEX_RE.test(v)) return v;
  return v in colors ? colors[v as ThemeToken] : null;
}

/** Background colour of a block, if it is a plain colour/preset. */
export function backgroundHex(style: Record<string, unknown>, colors: Colors): string | null {
  const bg = style.background;
  if (typeof bg === "string") {
    if (bg === "none" || bg === "") return null;
    if (bg === "muted") return colors.muted;
    if (bg === "accent") return colors.accent;
    if (bg === "dark") return "#171717";
    return toHex(bg, colors);
  }
  if (isObj(bg) && bg.type === "color") return toHex(bg.color, colors);
  return null;
}

/** Contrast ratio when a block has explicit text + background colours and the ratio is below 4.5 (else null). */
export function lowContrast(block: Block, colors: Colors): number | null {
  const style = isObj(block.props.style) ? block.props.style : {};
  const fg = toHex(style.textColor, colors);
  if (!fg) return null;
  const bg = backgroundHex(style, colors) ?? colors.background;
  const r = contrastRatio(fg, bg);
  return r !== null && r < 4.5 ? r : null;
}

function buttonsOf(b: Block): Record<string, unknown>[] {
  const out: Record<string, unknown>[] = [];
  if (b.type === "Button") out.push({ label: b.props.label, href: isObj(b.props.link) ? b.props.link.href : b.props.link });
  if (Array.isArray(b.props.ctas)) out.push(...b.props.ctas.filter(isObj));
  for (const k of ["link", "primary", "secondary"]) {
    const v = b.props[k];
    if (b.type !== "Button" && isObj(v) && str(v.href).trim()) out.push(v);
  }
  return out;
}

/** Gentle, non-blocking suggestions shown in the "Tips" list. Pure. */
export function computeTips(tree: readonly Block[], colors: Colors): Tip[] {
  const tips: Tip[] = [];
  const all = flatten(tree);
  const hasHeading = all.some((b) => b.type === "Heading" || str(b.props.heading).trim() !== "");
  if (all.length && !hasHeading) tips.push({ id: "no-heading", blockId: null, message: "This page has no heading yet. A clear heading helps visitors and Google." });
  for (const b of all) {
    const name = friendlyName(b.type);
    const imgs: Record<string, unknown>[] = [b.props.image, b.props.avatar].filter(isObj);
    if (Array.isArray(b.props.images)) imgs.push(...b.props.images.filter(isObj));
    if (imgs.some((i) => str(i.url).trim() && !str(i.alt).trim())) {
      tips.push({ id: `alt:${b.id}`, blockId: b.id, message: `${name}: describe your picture so blind visitors and Google understand it.` });
    }
    if (buttonsOf(b).some((x) => str(x.href).trim() && !str(x.label).trim())) {
      tips.push({ id: `btn:${b.id}`, blockId: b.id, message: `${name}: a button has no text. Add words so people know what it does.` });
    } else if (b.type === "Button" && !str(b.props.label).trim()) {
      tips.push({ id: `btn:${b.id}`, blockId: b.id, message: `${name}: the button has no text.` });
    }
    if (lowContrast(b, colors) !== null) {
      tips.push({ id: `contrast:${b.id}`, blockId: b.id, message: `${name}: the text is hard to read on this background. Try a darker or lighter text colour.` });
    }
  }
  return tips;
}
