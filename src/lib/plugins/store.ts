import { z } from "zod";
import { db } from "@/lib/db";
import { updateBlob } from "@/lib/events/blob";
import { PLUGINS, type PluginId } from "./registry";

// Flags live in PageLayout (type CUSTOM_PAGE, slug "__plugins"); jsonBlocks = { [pluginId]: boolean }.
const SLUG = "__plugins";
const TTL_MS = 30_000;

const flagsSchema = z.record(z.string(), z.boolean());
type Flags = Record<string, boolean>;

const g = globalThis as unknown as { __pluginFlags?: { at: number; flags: Flags } };

async function load(): Promise<Flags> {
  const c = g.__pluginFlags;
  if (c && Date.now() - c.at < TTL_MS) return c.flags;
  let flags: Flags = {};
  try {
    const row = await db.pageLayout.findUnique({ where: { type_slug: { type: "CUSTOM_PAGE", slug: SLUG } } });
    const p = flagsSchema.safeParse(row?.jsonBlocks);
    if (p.success) flags = p.data;
  } catch {
    // DB unavailable: fall back to defaults rather than breaking the caller.
  }
  g.__pluginFlags = { at: Date.now(), flags };
  return flags;
}

/** Effective flags for every registered plugin (stored value, else the registry default). */
export async function getPluginStates(): Promise<Record<PluginId, boolean>> {
  const flags = await load();
  return Object.fromEntries(PLUGINS.map((p) => [p.id, flags[p.id] ?? p.defaultEnabled])) as Record<PluginId, boolean>;
}

/** Cached (30s per instance; invalidated immediately on toggle in this instance). */
export async function isPluginEnabled(id: PluginId): Promise<boolean> {
  return (await getPluginStates())[id];
}

export async function setPluginEnabled(id: PluginId, enabled: boolean): Promise<void> {
  const flags = await updateBlob(SLUG, (current) => {
    const p = flagsSchema.safeParse(current);
    const next: Flags = { ...(p.success ? p.data : {}), [id]: enabled };
    return { write: true, value: next, result: next };
  });
  g.__pluginFlags = { at: Date.now(), flags };
}
