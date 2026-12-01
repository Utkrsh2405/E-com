"use server";

import { requirePermission } from "@/lib/guard";
import { THEME_PRESETS } from "./theme-presets";
import { setThemeSettings, type ThemeActionResult } from "./theme-actions";

/** Applies a built-in theme preset (validated + audited + revalidated by setThemeSettings). Permission: pages:write. */
export async function applyThemePreset(presetId: string): Promise<ThemeActionResult> {
  await requirePermission("pages:write");
  if (typeof presetId !== "string" || presetId.length > 64) return { ok: false, error: "Preset not found" };
  const preset = THEME_PRESETS.find((p) => p.id === presetId);
  if (!preset) return { ok: false, error: "Preset not found" };
  return setThemeSettings(preset.settings);
}
