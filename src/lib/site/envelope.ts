/**
 * Draft/publish envelope shared by header-config and footer-config.
 * Stored value: { published: Config | null, draft: Config | null }. A bare config object (no envelope) is
 * accepted as "published" so hand-seeded settings keep working. Pure module.
 */
export type Envelope<T> = { published: T | null; draft: T | null };

function isRecord(v: unknown): v is Record<string, unknown> {
  return !!v && typeof v === "object" && !Array.isArray(v);
}

export function parseEnvelope<T>(raw: unknown, parse: (v: unknown) => T | null): Envelope<T> {
  if (!isRecord(raw)) return { published: null, draft: null };
  if ("published" in raw || "draft" in raw) {
    return { published: raw.published == null ? null : parse(raw.published), draft: raw.draft == null ? null : parse(raw.draft) };
  }
  return { published: parse(raw), draft: null };
}

export const emptyEnvelope = <T>(): Envelope<T> => ({ published: null, draft: null });
export const withDraft = <T>(e: Envelope<T>, draft: T): Envelope<T> => ({ published: e.published, draft });
export const publishDraft = <T>(e: Envelope<T>, next: T): Envelope<T> => ({ published: next, draft: null });
