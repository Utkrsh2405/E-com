import type { Block } from "@/components/blocks/registry";

export type Obj = Record<string, unknown>;
export const isObj = (v: unknown): v is Obj => !!v && typeof v === "object" && !Array.isArray(v);

export type CollectionOption = { slug: string; title: string };

export type MediaPick = { url: string; alt: string };

export const ALLOWED_IMAGE_TYPES = ["image/jpeg", "image/png", "image/webp", "image/avif", "image/gif"] as const;
export const MAX_UPLOAD_BYTES = 10 * 1024 * 1024;

export function newId(prefix = "i") {
  return `${prefix}_${Math.random().toString(36).slice(2, 10)}${Date.now().toString(36)}`;
}

/** Cheap clone of plain JSON-like values (props never contain File objects). */
export function clone<T>(v: T): T {
  return structuredClone(v);
}

/** Returns a copy of `block` with props.style[name] set (removing the key when value is undefined). */
export function withStyle(block: Block, name: string, value: unknown): Block {
  const style = isObj(block.props.style) ? { ...block.props.style } : {};
  if (value === undefined) delete style[name];
  else style[name] = value;
  return { ...block, props: { ...block.props, style } };
}

export function reorder<T>(list: readonly T[], from: number, to: number): T[] {
  if (from === to || from < 0 || to < 0 || from >= list.length || to >= list.length) return list.slice();
  const c = list.slice();
  const [m] = c.splice(from, 1);
  c.splice(to, 0, m);
  return c;
}
