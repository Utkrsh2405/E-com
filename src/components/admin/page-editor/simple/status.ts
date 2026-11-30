export type PageStatus = { label: string; tone: "neutral" | "success" | "warning" };

/** Always-visible status chip text. */
export function pageStatus(published: boolean, draftExists: boolean, dirty: boolean): PageStatus {
  if (!published) return { label: "Draft - not live yet", tone: "neutral" };
  if (draftExists || dirty) return { label: "Live with unpublished changes", tone: "warning" };
  return { label: "Live", tone: "success" };
}

/** Autosave indicator in plain words. */
export function saveText(busy: boolean, failed: boolean, dirty: boolean): string {
  if (busy) return "Saving...";
  if (failed) return "Could not save - retrying";
  return dirty ? "Changes not saved yet" : "All changes saved";
}

/** Public URL of a page: "/" for home, "/pages/<slug>" otherwise. */
export function liveUrl(type: "HOME" | "CUSTOM_PAGE", slug: string | null): string {
  return type === "HOME" ? "/" : `/pages/${slug ?? ""}`;
}
