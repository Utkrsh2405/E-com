"use server";

import { revalidatePath, revalidateTag } from "next/cache";
import { z } from "zod";
import { registerBuiltinCaches } from "@/lib/cache-tools/builtin";
import { appendCacheLog, CACHE_LOG_KEY } from "@/lib/cache-tools/log";
import { readCacheLog } from "@/lib/cache-tools/log-read";
import { clearMemoryCaches } from "@/lib/cache-tools/registry";
import { ALL_TAGS, groupById, isValidTag, validatePurgePath } from "@/lib/cache-tools/tags";
import { audit, requirePermission } from "@/lib/guard";
import { limitBy } from "@/lib/rate-limit";
import { setSetting } from "@/lib/settings/store";

export type CacheResult = { ok: true; message: string } | { ok: false; error: string };

const input = z.discriminatedUnion("kind", [
  z.object({ kind: z.literal("group"), id: z.string().max(40) }),
  z.object({ kind: z.literal("everything"), confirm: z.string().max(10) }),
  z.object({ kind: z.literal("path"), path: z.string().max(400) }),
  z.object({ kind: z.literal("tag"), tag: z.string().max(150) }),
  z.object({ kind: z.literal("memory") }),
]);

/** Single entry point for every cache purge. Permission cache:clear, rate-limited, audited, logged (last 20). */
export async function runCacheAction(raw: unknown): Promise<CacheResult> {
  const user = await requirePermission("cache:clear");
  const parsed = input.safeParse(raw);
  if (!parsed.success) return { ok: false, error: "Invalid request" };
  if (!(await limitBy("cache-clear", user.id ?? "anon", 12, 60))) return { ok: false, error: "Too many purges. Wait a minute and try again." };
  const a = parsed.data;

  let action: string;
  let detail: string;
  let message: string;

  switch (a.kind) {
    case "group": {
      const g = groupById(a.id);
      if (!g) return { ok: false, error: "Unknown cache group" };
      for (const t of g.tags) revalidateTag(t, "max");
      if (g.id === "products" || g.id === "collections" || g.id === "storefront") revalidatePath("/", "layout");
      action = `clear:${g.id}`;
      detail = `${g.tags.length} tags`;
      message = `${g.label} cache cleared (${g.tags.length} tags). Pages rebuild on next visit.`;
      break;
    }
    case "everything": {
      if (a.confirm !== "CLEAR") return { ok: false, error: "Type CLEAR to confirm" };
      for (const t of ALL_TAGS) revalidateTag(t, "max");
      revalidatePath("/", "layout");
      action = "clear:everything";
      detail = `${ALL_TAGS.length} tags + all paths`;
      message = `Everything cleared (${ALL_TAGS.length} tags and the whole site layout). Expect slower first loads while pages rebuild.`;
      break;
    }
    case "path": {
      const v = validatePurgePath(a.path);
      if (!v.ok) return v;
      revalidatePath(v.path);
      action = "purge:path";
      detail = v.path;
      message = `Purged ${v.path}`;
      break;
    }
    case "tag": {
      if (!isValidTag(a.tag)) return { ok: false, error: "Unknown tag. Pick one from the list or use product:slug / collection:slug / page:slug / blog:slug." };
      revalidateTag(a.tag, "max");
      action = "purge:tag";
      detail = a.tag;
      message = `Purged tag ${a.tag}`;
      break;
    }
    case "memory": {
      registerBuiltinCaches();
      const res = await clearMemoryCaches();
      const okCount = res.filter((r) => r.ok).length;
      action = "clear:memory";
      detail = `${okCount}/${res.length} caches`;
      message = res.length ? `Cleared ${okCount} of ${res.length} in-memory caches on this server instance.` : "No in-memory caches are registered.";
      break;
    }
  }

  await audit(user.id ?? null, `cache.${action}`, undefined, { detail });
  try {
    const log = await readCacheLog();
    const who = (user as { name?: string | null; email?: string | null }).name ?? (user as { email?: string | null }).email ?? user.id ?? "unknown";
    await setSetting(CACHE_LOG_KEY, { items: appendCacheLog(log, { at: new Date().toISOString(), by: String(who), action, detail }) });
  } catch {
    /* logging must not fail the purge */
  }
  revalidatePath("/admin/tools/cache");
  return { ok: true, message };
}
