import type { Block } from "../tree";

export type StarterNiche = "fashion" | "electronics" | "beauty" | "food" | "home" | "minimal" | "general";
export type StarterKind = "home" | "page";

export type Starter = {
  id: string;
  name: string;
  description: string;
  niche: StarterNiche;
  kind: StarterKind;
  /** Hex for the card swatch. */
  accent: string;
  tags: string[];
  /** Builds a fresh block tree (new ids every call). Validates with validateBlocks; never contains CustomCode. */
  build: () => Block[];
};
