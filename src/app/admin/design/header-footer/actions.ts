"use server";

import { revalidatePath } from "next/cache";
import { audit, ForbiddenError, requirePermission } from "@/lib/guard";
import { limitBy } from "@/lib/rate-limit";
import { setSetting } from "@/lib/settings/store";
import { publishDraft, withDraft, type Envelope } from "@/lib/site/envelope";
import { readFooterEnvelope, readHeaderEnvelope } from "@/lib/site/config";
import { FOOTER_KEY, footerConfigSchema } from "@/lib/site/footer-schema";
import { HEADER_KEY, headerConfigSchema } from "@/lib/site/header-schema";

export type DesignResult = { ok: true; message: string } | { ok: false; error: string };

async function guard() {
  try {
    return await requirePermission("settings:manage");
  } catch (e) {
    if (e instanceof ForbiddenError) return requirePermission("pages:write");
    throw e;
  }
}

const KINDS = {
  header: { key: HEADER_KEY, schema: headerConfigSchema, read: readHeaderEnvelope },
  footer: { key: FOOTER_KEY, schema: footerConfigSchema, read: readFooterEnvelope },
} as const;
type Kind = keyof typeof KINDS;

function issueText(issues: { path: PropertyKey[]; message: string }[]): string {
  const i = issues[0];
  return i ? `${i.path.map(String).join(".") || "config"}: ${i.message}` : "Invalid configuration";
}

async function run(kind: string, input: unknown, mode: "draft" | "publish" | "reset"): Promise<DesignResult> {
  const user = await guard();
  if (kind !== "header" && kind !== "footer") return { ok: false, error: "Unknown target" };
  if (!(await limitBy("design-save", user.id ?? "anon", 60, 60))) return { ok: false, error: "Too many saves. Wait a moment." };
  const k = KINDS[kind as Kind];
  if (mode === "reset") {
    await setSetting(k.key, { published: null, draft: null });
    await audit(user.id ?? null, `design.${kind}.reset`, { type: "StoreSetting", id: k.key });
    revalidatePath("/", "layout");
    return { ok: true, message: "Reset to the default design" };
  }
  const parsed = k.schema.safeParse(input);
  if (!parsed.success) return { ok: false, error: issueText(parsed.error.issues) };
  // Re-read the stored envelope so the other half (published vs draft) is never overwritten by stale client state.
  const current = (await k.read()) as Envelope<unknown>;
  const next = mode === "publish" ? publishDraft(current, parsed.data) : withDraft(current, parsed.data);
  await setSetting(k.key, next);
  await audit(user.id ?? null, `design.${kind}.${mode}`, { type: "StoreSetting", id: k.key });
  if (mode === "publish") revalidatePath("/", "layout");
  return { ok: true, message: mode === "publish" ? "Published to the storefront" : "Draft saved" };
}

export async function saveDesignDraft(kind: string, config: unknown) {
  return run(kind, config, "draft");
}
export async function publishDesign(kind: string, config: unknown) {
  return run(kind, config, "publish");
}
export async function resetDesign(kind: string) {
  return run(kind, null, "reset");
}

/** Drops both unpublished drafts so the storefront and the editor fall back to what is published. */
export async function discardDrafts(): Promise<DesignResult> {
  const user = await guard();
  for (const kind of ["header", "footer"] as const) {
    const k = KINDS[kind];
    const current = (await k.read()) as Envelope<unknown>;
    if (!current.draft) continue;
    await setSetting(k.key, { published: current.published, draft: null });
    await audit(user.id ?? null, `design.${kind}.discard`, { type: "StoreSetting", id: k.key });
  }
  return { ok: true, message: "Draft discarded" };
}
