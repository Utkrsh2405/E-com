import type { Starter } from "./types";
import { FASHION_STARTERS } from "./fashion";
import { NICHE_STARTERS } from "./niches";

export type { Starter, StarterNiche, StarterKind } from "./types";

/** All starter designs (homepages first, then pages). Each `build()` returns fresh block ids. */
export const STARTERS: Starter[] = [...FASHION_STARTERS, ...NICHE_STARTERS];

export function getStarter(id: string): Starter | undefined {
  return STARTERS.find((s) => s.id === id);
}
