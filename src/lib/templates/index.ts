import { buildPage } from "./pages";
import { SET_A } from "./set-a";
import { SET_B } from "./set-b";
import { SET_C } from "./set-c";
import type { StoreTemplate } from "./types";

export * from "./types";

/** Ready-made shops: each has its own theme, header style, artwork and five pages. */
export const TEMPLATES: StoreTemplate[] = [...SET_A, ...SET_B, ...SET_C].map((t) => ({ ...t, build: (page) => buildPage(t, page) }));
export const getTemplate = (id: string): StoreTemplate | undefined => TEMPLATES.find((t) => t.id === id);
