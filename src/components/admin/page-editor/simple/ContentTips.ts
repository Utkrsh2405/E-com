/** Friendly, non-blocking "Looks good" tips for a block (pure). Never blocks saving. */
import type { Block } from "@/components/blocks/tree";
import { HEX_RE } from "@/components/blocks/shared";
import { contrastRatio } from "../panels/contrast";
import { isObj } from "../util";
import { bgHexOf } from "./StylePresets";

export type Tip = { id: string; tone: "warning" | "info"; text: string };

export function pictureTip(img: unknown): Tip | null {
  if (!isObj(img) || typeof img.url !== "string" || !img.url) return null;
  return typeof img.alt === "string" && img.alt.trim() ? null : { id: "alt", tone: "warning", text: "Add a short description of the picture." };
}

export function buttonTip(btn: unknown): Tip | null {
  if (!isObj(btn)) return null;
  const label = typeof btn.label === "string" ? btn.label.trim() : "";
  const href = typeof btn.href === "string" ? btn.href.trim() : "";
  if (!label && !href) return null;
  if (!label) return { id: "btn-text", tone: "warning", text: "This button has no text yet." };
  if (!href) return { id: "btn-link", tone: "warning", text: "Choose where this button goes." };
  return null;
}

/** Contrast between the chosen text colour and the background, in plain words. Only when both are known. */
export function contrastTip(style: Record<string, unknown>, colors: Record<string, string>): Tip | null {
  const t = style.textColor;
  if (typeof t !== "string" || !t) return null;
  const fg = HEX_RE.test(t) ? t : (colors[t] ?? null);
  const bg = bgHexOf(style, colors);
  if (!fg || !bg) return null;
  const r = contrastRatio(fg, bg);
  if (r === null || r >= 4.5) return null;
  return { id: "contrast", tone: "warning", text: "The text may be hard to read on this background. Try a lighter or darker text colour." };
}

/** All tips for a block: its style, picture fields and button fields (shallow). */
export function blockTips(block: Block, colors: Record<string, string>): Tip[] {
  const out: Tip[] = [];
  const style = isObj(block.props.style) ? block.props.style : {};
  const c = contrastTip(style, colors);
  if (c) out.push(c);
  for (const [k, v] of Object.entries(block.props)) {
    if (k === "style") continue;
    if (isObj(v) && "url" in v) {
      const p = pictureTip(v);
      if (p) out.push(p);
    } else if (isObj(v) && "label" in v) {
      const b = buttonTip(v);
      if (b) out.push(b);
    } else if (Array.isArray(v) && k === "ctas") {
      for (const b of v) {
        const t = buttonTip(b);
        if (t) {
          out.push(t);
          break;
        }
      }
    }
  }
  const seen = new Set<string>();
  return out.filter((t) => !seen.has(t.id) && seen.add(t.id));
}
