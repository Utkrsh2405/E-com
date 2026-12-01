"use server";

import { revalidatePath } from "next/cache";
import { audit } from "@/lib/guard";
import { limitBy } from "@/lib/rate-limit";
import { setSetting } from "@/lib/settings/store";
import { requireAny } from "@/lib/site/guard-any";
import { DEFAULT_LLMS_SETTINGS, LLMS_KEY, llmsSettingsSchema, validateLlmsText } from "@/lib/site/llms";
import { generateLlms } from "@/lib/site/llms-data";

export type SaveResult = { ok: true; message: string } | { ok: false; errors: string[] };
const guard = () => requireAny("settings:manage", "seo:write");

export async function saveLlms(input: unknown): Promise<SaveResult> {
  const user = await guard();
  const parsed = llmsSettingsSchema.safeParse(input);
  if (!parsed.success) return { ok: false, errors: parsed.error.issues.slice(0, 3).map((i) => `${i.path.join(".")}: ${i.message}`) };
  const s = parsed.data;
  const errors = [
    ...(!s.llmsAuto || s.llms.trim() ? validateLlmsText(s.llms).map((e) => `llms.txt: ${e}`) : []),
    ...(!s.fullAuto || s.full.trim() ? validateLlmsText(s.full).map((e) => `llms-full.txt: ${e}`) : []),
  ];
  if (errors.length) return { ok: false, errors };
  await setSetting(LLMS_KEY, s);
  await audit(user.id ?? null, "seo.llms.update", { type: "StoreSetting", id: LLMS_KEY }, { llmsAuto: s.llmsAuto, fullAuto: s.fullAuto, llmsBytes: s.llms.length, fullBytes: s.full.length });
  revalidatePath("/admin/settings/llms");
  return { ok: true, message: "Saved. Changes are live at /llms.txt and /llms-full.txt." };
}

/** Builds the auto-generated text for the editor (not saved until the admin saves). */
export async function autoGenerateLlms(kind: "llms" | "full"): Promise<{ ok: true; text: string } | { ok: false; error: string }> {
  const user = await guard();
  if (kind !== "llms" && kind !== "full") return { ok: false, error: "Invalid kind" };
  if (!(await limitBy("llms-gen", user.id ?? "anon", 20, 60))) return { ok: false, error: "Too many requests. Wait a moment." };
  return { ok: true, text: await generateLlms(kind) };
}

export async function resetLlms(): Promise<SaveResult> {
  const user = await guard();
  await setSetting(LLMS_KEY, DEFAULT_LLMS_SETTINGS);
  await audit(user.id ?? null, "seo.llms.reset", { type: "StoreSetting", id: LLMS_KEY });
  revalidatePath("/admin/settings/llms");
  return { ok: true, message: "Reset: both files are auto-generated again." };
}
