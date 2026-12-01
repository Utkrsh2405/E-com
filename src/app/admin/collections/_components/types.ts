import type { Condition, RuleSet } from "@/lib/collections/rules";

export type ProductRef = { id: string; title: string; status?: string; image?: string | null };
export type RuleDraft = { match: RuleSet["match"]; conditions: Condition[] };
export const EMPTY_RULES: RuleDraft = { match: "all", conditions: [{ field: "tag", op: "eq", value: "" }] };
export const iconBtn =
  "inline-flex h-8 w-8 items-center justify-center rounded-md text-muted transition-colors hover:bg-surface-muted hover:text-text " +
  "focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-ring disabled:pointer-events-none disabled:opacity-40";
