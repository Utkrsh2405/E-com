import type { ReactNode } from "react";
import type { Block } from "@/components/blocks/tree";
import { HEX_RE } from "@/components/blocks/shared";
import { DEFAULT_COLORS, THEME_TOKENS, type ThemeToken } from "@/lib/pages/theme-shared";
import { cn } from "@/components/ui";
import { isObj } from "../util";

const col = (v: unknown): string | null => {
  if (typeof v !== "string") return null;
  if (HEX_RE.test(v)) return v;
  return (THEME_TOKENS as readonly string[]).includes(v) ? DEFAULT_COLORS[v as ThemeToken] : null;
};

/** Background of a top-level block as a CSS value built only from validated hex colors (preview only). */
function backgroundOf(b: Block): string | undefined {
  const s = isObj(b.props.style) ? b.props.style : {};
  const bg = s.background;
  if (typeof bg === "string") return HEX_RE.test(bg) ? bg : bg === "dark" ? "#171717" : bg === "muted" ? "#f4f4f5" : bg === "accent" ? "#e0e7ff" : undefined;
  if (isObj(bg)) {
    if (bg.type === "color") return col(bg.color) ?? undefined;
    if (bg.type === "gradient" && isObj(bg.gradient)) {
      const a = col(bg.gradient.from);
      const z = col(bg.gradient.to);
      if (a && z) return `linear-gradient(135deg,${a},${z})`;
    }
    if (bg.type === "image") return "#a1a1aa";
  }
  return undefined;
}

const isDark = (bg?: string) => !!bg && (bg === "#171717" || bg.startsWith("linear-gradient"));

function Node({ b, dark }: { b: Block; dark: boolean }): ReactNode {
  const bar = dark ? "bg-white/70" : "bg-neutral-400";
  switch (b.type) {
    case "Heading":
      return <span className={cn("block h-2 w-3/4 rounded-sm", dark ? "bg-white" : "bg-neutral-700")} />;
    case "Text":
      return (
        <span className="block space-y-0.5">
          <span className={cn("block h-1 w-full rounded-sm", bar)} />
          <span className={cn("block h-1 w-5/6 rounded-sm", bar)} />
        </span>
      );
    case "Button":
      return <span className={cn("block h-2.5 w-10 rounded-full", dark ? "bg-white" : "bg-indigo-500")} />;
    case "Image":
    case "ImageText":
    case "Gallery":
    case "Carousel":
    case "Video":
      return <span className="block h-10 w-full rounded-sm bg-neutral-300" />;
    case "Divider":
      return <span className={cn("block h-px w-full", bar)} />;
    case "Section": {
      const kids = b.children ?? [];
      const layout = b.props.layout;
      const row = layout === "columns" || layout === "grid" || b.props.direction === "row";
      return (
        <span className={cn("flex gap-1.5", row ? "flex-row items-stretch" : "flex-col", b.props.alignItems === "center" && !row && "items-center")}>
          {kids.slice(0, 6).map((k) => (
            <span key={k.id} className={cn("min-w-0", row && "flex-1")}>
              <Node b={k} dark={dark} />
            </span>
          ))}
        </span>
      );
    }
    default:
      return <span className={cn("block h-4 w-full rounded-sm border border-dashed", dark ? "border-white/60" : "border-neutral-400")} />;
  }
}

/** Mini wireframe of a template's block tree (CSS only, no images). */
export function TemplateSchematic({ blocks }: { blocks: Block[] }) {
  return (
    <div aria-hidden="true" className="space-y-1 overflow-hidden rounded-md border border-border bg-white p-1.5">
      {blocks.slice(0, 4).map((b) => {
        const bg = backgroundOf(b);
        return (
          <div key={b.id} className="rounded-sm p-1.5" style={bg ? { background: bg } : undefined}>
            <Node b={b} dark={isDark(bg)} />
          </div>
        );
      })}
    </div>
  );
}
