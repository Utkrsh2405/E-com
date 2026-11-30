import { z } from "zod";
import { getBlockDef, parseBlockProps } from "@/components/blocks/registry";
import { MAX_CHILDREN, MAX_DEPTH, MAX_TOTAL_BLOCKS, canContain, isContainerType, type Block } from "@/components/blocks/tree";
import { CUSTOM_CODE_TYPE, MAX_CUSTOM_CODE_BLOCKS } from "@/components/blocks/custom-code-limits";

export const PAGE_SLUG_RE = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
export const RESERVED_SLUGS = ["admin", "api", "cart", "checkout", "collections", "products", "pages"] as const;
/** Total blocks per page across the whole tree (see MAX_TOTAL_BLOCKS in components/blocks/tree.ts). */
export const MAX_BLOCKS = MAX_TOTAL_BLOCKS;
export const DRAFT_MARKER = "draft"; // templateId value of draft-copy rows
export const draftSlugFor = (liveId: string) => `__draft__${liveId}`;

export const idSchema = z.string().min(1).max(64);

export const pageSlugSchema = z
  .string()
  .trim()
  .toLowerCase()
  .min(1, "Slug is required")
  .max(100)
  .regex(PAGE_SLUG_RE, "Lowercase letters, numbers and hyphens only")
  .refine((s) => !(RESERVED_SLUGS as readonly string[]).includes(s), "That slug is reserved");

// Ids must start with "b_" so they can never collide with Object.prototype keys ("__proto__", "constructor"...).
export const BLOCK_ID_RE = /^b_[A-Za-z0-9_-]{1,62}$/;

const MAX_PAYLOAD = 500_000;

type Issue = { path: (string | number)[]; message: string };

const isRec = (v: unknown): v is Record<string, unknown> => !!v && typeof v === "object" && !Array.isArray(v);

/**
 * Walks the block tree with explicit depth / count tracking (no unbounded recursion: depth <= MAX_DEPTH, children <= MAX_CHILDREN,
 * total <= MAX_TOTAL_BLOCKS). Returns the validated tree or a list of issues.
 */
function validateTree(input: unknown): { blocks: Block[]; issues: Issue[] } {
  const issues: Issue[] = [];
  if (!Array.isArray(input)) return { blocks: [], issues: [{ path: [], message: "Blocks must be an array" }] };
  const seen = new Set<string>();
  let total = 0;
  let codeBlocks = 0;
  let overflow = false;

  const walk = (list: unknown[], depth: number, num: string, path: (string | number)[], parent: Block | null): Block[] => {
    const out: Block[] = [];
    list.forEach((raw, i) => {
      if (overflow) return;
      const n = `${num}${i + 1}`;
      const p = [...path, i];
      if (++total > MAX_TOTAL_BLOCKS) {
        overflow = true;
        issues.push({ path: p, message: `At most ${MAX_TOTAL_BLOCKS} blocks per page` });
        return;
      }
      if (!isRec(raw)) {
        issues.push({ path: p, message: `Block #${n}: must be an object` });
        return;
      }
      const { id, type, props, children } = raw;
      if (typeof id !== "string" || !BLOCK_ID_RE.test(id)) {
        issues.push({ path: [...p, "id"], message: "Invalid block id" });
        return;
      }
      if (typeof type !== "string" || type.length > 64) {
        issues.push({ path: [...p, "type"], message: `Block #${n}: invalid type` });
        return;
      }
      if (seen.has(id)) {
        issues.push({ path: [...p, "id"], message: "Duplicate block id" });
        return;
      }
      seen.add(id);
      const def = getBlockDef(type);
      if (!def) {
        issues.push({ path: [...p, "type"], message: `Unknown block type "${type}"` });
        return;
      }
      if (parent && !canContain(parent.type, type)) {
        issues.push({ path: [...p, "type"], message: `${def.label} #${n}: type - not allowed inside ${parent.type}` });
        return;
      }
      if (type === CUSTOM_CODE_TYPE && ++codeBlocks > MAX_CUSTOM_CODE_BLOCKS) {
        issues.push({
          path: [...p, "type"],
          message: `${def.label} #${n}: type - At most ${MAX_CUSTOM_CODE_BLOCKS} Custom code blocks per page`,
        });
        return;
      }
      if (props !== undefined && !isRec(props)) {
        issues.push({ path: [...p, "props"], message: `${def.label} #${n}: props - must be an object` });
        return;
      }
      const r = def.schema.safeParse(props ?? {});
      if (!r.success) {
        for (const issue of r.error.issues) {
          issues.push({
            path: [...p, "props", ...issue.path.map((x) => (typeof x === "symbol" ? String(x) : x))],
            message: `${def.label} #${n}: ${issue.path.join(".") || "props"} - ${issue.message}`,
          });
        }
        return;
      }
      const node: Block = { id, type, props: r.data };
      if (children !== undefined && !(Array.isArray(children) && children.length === 0 && !isContainerType(type))) {
        if (!isContainerType(type)) {
          issues.push({ path: [...p, "children"], message: `${def.label} #${n}: children - this block cannot contain other blocks` });
          return;
        }
        if (!Array.isArray(children)) {
          issues.push({ path: [...p, "children"], message: `${def.label} #${n}: children - must be an array` });
          return;
        }
        if (children.length > MAX_CHILDREN) {
          issues.push({ path: [...p, "children"], message: `${def.label} #${n}: children - at most ${MAX_CHILDREN} blocks per container` });
          return;
        }
        if (children.length && depth >= MAX_DEPTH) {
          issues.push({ path: [...p, "children"], message: `${def.label} #${n}: children - blocks can be nested at most ${MAX_DEPTH} levels deep` });
          return;
        }
        node.children = walk(children, depth + 1, `${n}.`, [...p, "children"], node);
      } else if (isContainerType(type)) {
        node.children = [];
      }
      out.push(node);
    });
    return out;
  };

  const blocks = walk(input, 1, "", [], null);
  return { blocks, issues };
}

/** Strict validation (used on save/publish): every block must be a known type with valid props; nesting caps enforced. */
export const blocksSchema = z.unknown().transform((input, ctx): Block[] => {
  const { blocks, issues } = validateTree(input);
  for (const i of issues) ctx.addIssue({ code: "custom", path: i.path, message: i.message });
  return blocks;
});

export function validateBlocks(input: unknown): { ok: true; blocks: Block[] } | { ok: false; error: string } {
  let size = 0;
  try {
    size = JSON.stringify(input)?.length ?? 0;
  } catch {
    return { ok: false, error: "Invalid blocks" };
  }
  if (size > MAX_PAYLOAD) return { ok: false, error: "Page is too large" };
  const { blocks, issues } = validateTree(input);
  if (issues.length) return { ok: false, error: issues.slice(0, 3).map((i) => i.message).join("; ") };
  return { ok: true, blocks };
}

/** Lenient parse of stored JSON for rendering: drops unknown/invalid blocks (and their subtrees) instead of failing. */
export function parseStoredBlocks(json: unknown): Block[] {
  if (!Array.isArray(json)) return [];
  const seen = new Set<string>();
  let total = 0;
  const walk = (list: unknown[], depth: number, parentType: string | null): Block[] => {
    const out: Block[] = [];
    for (const raw of list.slice(0, parentType ? MAX_CHILDREN : MAX_TOTAL_BLOCKS)) {
      if (total >= MAX_TOTAL_BLOCKS) break;
      if (!isRec(raw)) continue;
      const { id, type, props, children } = raw;
      if (typeof id !== "string" || !BLOCK_ID_RE.test(id) || typeof type !== "string" || seen.has(id)) continue;
      if (parentType && !canContain(parentType, type)) continue;
      const parsed = parseBlockProps(type, props);
      if (!parsed) continue;
      seen.add(id);
      total++;
      const node: Block = { id, type, props: parsed };
      if (isContainerType(type)) node.children = Array.isArray(children) && depth < MAX_DEPTH ? walk(children, depth + 1, type) : [];
      out.push(node);
    }
    return out;
  };
  return walk(json, 1, null);
}

export const createPageSchema = z.object({ slug: pageSlugSchema });
