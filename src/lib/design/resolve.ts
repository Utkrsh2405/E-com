import { getDesignDefaults } from "./defaults";
import type { DesignDefaults, TemplateKind } from "./constants";

/** Pure variant: entity override ?? given defaults ?? "default". */
export function pickTemplateId(
  entityTemplateId: string | null | undefined,
  kind: TemplateKind,
  defaults?: Partial<DesignDefaults> | null,
): string {
  return entityTemplateId || defaults?.[kind] || "default";
}

/** entity override ?? global default ?? "default". Async: reads the cached global defaults. */
export async function resolveTemplateId(entityTemplateId: string | null | undefined, kind: TemplateKind): Promise<string> {
  if (entityTemplateId) return entityTemplateId;
  return pickTemplateId(null, kind, await getDesignDefaults());
}
