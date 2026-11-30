import type { Block } from "@/components/blocks/tree";

/**
 * What is currently being dragged. dataTransfer contents are unreadable during dragover, so the payload lives in a
 * module-level store (the editor, layers panel, picker and canvas iframe all share one JS realm).
 */
export type DragPayload =
  | { kind: "new"; type: string }
  | { kind: "template"; name: string; blocks: Block[] }
  | { kind: "move"; ids: string[] }
  | { kind: "files"; count: number };

let current: DragPayload | null = null;
const subs = new Set<() => void>();

export const dragStore = {
  get: (): DragPayload | null => current,
  set(p: DragPayload | null) {
    current = p;
    subs.forEach((f) => f());
  },
  clear() {
    if (current) {
      current = null;
      subs.forEach((f) => f());
    }
  },
  subscribe(f: () => void) {
    subs.add(f);
    return () => {
      subs.delete(f);
    };
  },
};

/** Payload for an in-flight drag: the store, or desktop files (dataTransfer.types contains "Files"). */
export function payloadFromEvent(e: { dataTransfer: DataTransfer | null }): DragPayload | null {
  if (current) return current;
  const dt = e.dataTransfer;
  if (dt && Array.from(dt.types ?? []).includes("Files")) return { kind: "files", count: dt.items?.length ?? 1 };
  return null;
}

/** Start a drag from a source element: registers the payload. */
export function beginDrag(e: { dataTransfer: DataTransfer | null }, payload: DragPayload, label: string) {
  dragStore.set(payload);
  const dt = e.dataTransfer;
  if (!dt) return;
  dt.effectAllowed = "copyMove";
  try {
    dt.setData("text/plain", label.slice(0, 80));
  } catch {
    /* some browsers throw for odd types */
  }
}
