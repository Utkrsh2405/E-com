import Link from "next/link";
import type { ReactNode } from "react";
import type { z } from "zod";
import type { ProductCardData } from "@/lib/shop/data";
import type { FieldSpec } from "./fields";
import { resolveColor, type InnerLayout } from "./style-css";
import type { FocalPoint, StyleProps } from "./shared";

/** Pre-resolved data for blocks that need it, keyed by block id (see lib/pages/data.ts). */
export type RenderCtx = { products: Record<string, ProductCardData[] | undefined> };

export const BLOCK_CATEGORIES = ["Hero", "Content", "Media", "Commerce", "Layout"] as const;
export type BlockCategory = (typeof BLOCK_CATEGORIES)[number];

export type BlockRenderCtx = RenderCtx & {
  id: string;
  width: StyleProps["width"];
  /** 0 for top-level blocks, 1+ for blocks nested in a container. */
  depth: number;
  /** Rendered children (containers only). */
  childNodes: ReactNode;
  /** Class for the container's inner layout element (styled by the generated scoped CSS). */
  innerClass: string | null;
  /** True inside the editor canvas (containers show an empty-state placeholder). */
  editing: boolean;
};

export type BlockDef<P = Record<string, unknown>> = {
  type: string;
  label: string;
  description: string;
  category: BlockCategory;
  /** Short icon name for the block picker (e.g. "image", "layout", "megaphone"). */
  icon: string;
  schema: z.ZodType<P, unknown>;
  defaults: P;
  fields: FieldSpec[];
  /** Vertical padding class used when `style.paddingY` is unset/"auto" for top-level blocks (preserves the pre-style look). */
  legacyPad: string;
  render: (props: P, ctx: BlockRenderCtx) => ReactNode;
  /** Containers only: inner layout description used to generate the scoped layout CSS. */
  inner?: (props: P) => InnerLayout;
};

/** Container classes for a block's content; `dflt` is the block's own max-width class. Nested blocks just fill their parent. */
export function box(ctx: { width: StyleProps["width"]; depth?: number }, dflt: string): string {
  if ((ctx.depth ?? 0) > 0) return "w-full";
  const w =
    ctx.width === "wide"
      ? "max-w-7xl"
      : ctx.width === "full"
        ? "max-w-none"
        : dflt === "max-w-6xl"
          ? "max-w-[var(--theme-container,72rem)]"
          : dflt;
  return `mx-auto w-full px-6 ${w}`;
}

export function Btn({ href, label, variant }: { href: string; label: string; variant: "light" | "dark" | "outline-light" | "outline-dark" }) {
  const cls = {
    light: "bg-white text-black",
    dark: "bg-black text-white",
    "outline-light": "border border-white text-white",
    "outline-dark": "border border-neutral-900 text-neutral-900",
  }[variant];
  return (
    <Link href={href} className={`inline-block rounded px-5 py-2.5 text-sm font-medium ${cls}`}>
      {label}
    </Link>
  );
}

const clampPct = (n: number) => Math.min(100, Math.max(0, Math.round(Number.isFinite(n) ? n : 50)));
/** object-position value from a validated focal point. */
export const objectPos = (f: FocalPoint | undefined): string => `${clampPct(f?.x ?? 50)}% ${clampPct(f?.y ?? 50)}%`;

/** Color (hex or theme token) usable in an inline style, or undefined. */
export const colorStyle = (v: unknown): string | undefined => resolveColor(v) ?? undefined;
