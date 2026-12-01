"use server";

import { revalidatePath } from "next/cache";
import { requirePermission } from "@/lib/guard";
import { setSetting } from "@/lib/settings/store";
import { SETUP_KEY } from "./logic";

export async function dismissSetupGuide(): Promise<void> {
  await requirePermission("settings:manage");
  await setSetting(SETUP_KEY, { dismissed: true });
  revalidatePath("/admin");
}

export async function restoreSetupGuide(): Promise<void> {
  await requirePermission("settings:manage");
  await setSetting(SETUP_KEY, { dismissed: false });
  revalidatePath("/admin");
}
