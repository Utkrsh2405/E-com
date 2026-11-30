export type EditorMode = "simple" | "advanced";
export const MODE_KEY = "pagebuilder-mode";
export const TOUR_KEY = "pagebuilder-tour-done";

/** Anything that is not exactly "advanced" is Simple (the default for new users). */
export function parseMode(raw: unknown): EditorMode {
  return raw === "advanced" ? "advanced" : "simple";
}

export function readMode(): EditorMode {
  try {
    return parseMode(localStorage.getItem(MODE_KEY));
  } catch {
    return "simple";
  }
}

export function writeMode(m: EditorMode): void {
  try {
    localStorage.setItem(MODE_KEY, m);
  } catch {
    /* storage unavailable: the choice just lasts for this visit */
  }
}

export function tourDone(): boolean {
  try {
    return localStorage.getItem(TOUR_KEY) === "1";
  } catch {
    return true; // cannot remember it, so do not nag
  }
}

export function markTourDone(): void {
  try {
    localStorage.setItem(TOUR_KEY, "1");
  } catch {
    /* ignore */
  }
}
