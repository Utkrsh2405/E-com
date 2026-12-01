/**
 * Reload the editor after a server-side restore / starter, without the "unsaved changes" prompt:
 * the server already holds the new draft, and the local copy is about to be discarded on purpose.
 * A capture-phase listener runs before the one registered by usePageActions and stops it.
 */
export function reloadEditor(): void {
  const skip = (e: Event) => e.stopImmediatePropagation();
  window.addEventListener("beforeunload", skip, true);
  window.location.reload();
}
