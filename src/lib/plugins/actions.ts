"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { audit, requirePermission } from "@/lib/guard";
import { PLUGIN_IDS } from "./registry";
import { getPluginStates, setPluginEnabled } from "./store";

const input = z.object({ id: z.enum(PLUGIN_IDS), enabled: z.enum(["true", "false"]) });

export async function togglePlugin(formData: FormData): Promise<void> {
  const user = await requirePermission("plugins:manage");
  const p = input.safeParse({ id: formData.get("id"), enabled: formData.get("enabled") });
  if (!p.success) return;
  const enabled = p.data.enabled === "true";
  const before = (await getPluginStates())[p.data.id];
  await setPluginEnabled(p.data.id, enabled);
  await audit(user.id, "plugin.toggle", { type: "Plugin", id: p.data.id }, { from: before, to: enabled });
  revalidatePath("/admin/plugins");
}
