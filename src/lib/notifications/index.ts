import { getSetting } from "@/lib/settings/store";
import { getStoreProfile } from "@/lib/store-profile";
import { DEFAULT_TEMPLATES, TEMPLATE_NAMES, isTemplateName, renderDef, type Rendered, type TemplateDef, type TemplateName } from "./render";

export * from "./render";

export const EMAIL_TEMPLATES_KEY = "email-templates";
export type TemplateMap = Record<TemplateName, TemplateDef>;

/** Tolerant parse: stored overrides merged over defaults; invalid entries fall back to the default. */
export function parseTemplateMap(v: unknown): TemplateMap {
  const raw = v && typeof v === "object" ? (v as Record<string, unknown>) : {};
  const out = { ...DEFAULT_TEMPLATES } as TemplateMap;
  for (const n of TEMPLATE_NAMES) {
    const e = raw[n] as Partial<TemplateDef> | undefined;
    if (e && typeof e.subject === "string" && typeof e.body === "string") {
      out[n] = { enabled: typeof e.enabled === "boolean" ? e.enabled : DEFAULT_TEMPLATES[n].enabled, subject: e.subject, body: e.body };
    }
  }
  return out;
}

export function getTemplates(): Promise<TemplateMap> {
  return getSetting(EMAIL_TEMPLATES_KEY, parseTemplateMap, DEFAULT_TEMPLATES as TemplateMap);
}

export async function isTemplateEnabled(name: TemplateName): Promise<boolean> {
  return (await getTemplates())[name].enabled;
}

/**
 * Renders a notification: subject (single line), html (escaped, minimal layout) and text.
 * store_name / store_email are filled from the store profile unless the caller overrides them.
 * Callers should check isTemplateEnabled(name) before sending.
 */
export async function renderTemplate(name: TemplateName, vars: Record<string, string | number | undefined>): Promise<Rendered> {
  if (!isTemplateName(name)) throw new Error("Unknown template");
  const [templates, profile] = await Promise.all([getTemplates(), getStoreProfile()]);
  return renderDef(name, templates[name], { store_name: profile.name, store_email: profile.email, ...vars });
}
