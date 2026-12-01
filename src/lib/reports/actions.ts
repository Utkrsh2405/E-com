"use server";

import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { db } from "@/lib/db";
import { audit, requirePermission } from "@/lib/guard";
import { definitionFromParams, reportIdSchema, reportNameSchema, scheduleSchema } from "./schema";
import { definitionToSaved } from "./saved";

const MAX_SAVED_REPORTS = 200;

function fail(msg: string): never {
  redirect(`/admin/reports?error=${encodeURIComponent(msg.slice(0, 300))}`);
}

/**
 * Saves (creates, or updates when `id` is present) a report from the builder form fields.
 * `schedule` is stored as free text only: there is NO scheduling runner yet, nothing is emailed automatically.
 */
export async function saveReport(formData: FormData): Promise<void> {
  const user = await requirePermission("reports:read");

  const name = reportNameSchema.safeParse(formData.get("name"));
  if (!name.success) fail(name.error.issues[0]?.message ?? "Invalid name");
  const schedule = scheduleSchema.safeParse(formData.get("schedule") ?? "");
  if (!schedule.success) fail("Invalid schedule text");
  const def = definitionFromParams(formData);
  if (!def.ok) fail(def.error);

  const idRaw = formData.get("id");
  const data = {
    name: name.data,
    schedule: schedule.data || null,
    ...definitionToSaved(def.value),
  };

  let id: string;
  if (typeof idRaw === "string" && idRaw) {
    const parsedId = reportIdSchema.safeParse(idRaw);
    if (!parsedId.success) fail("Invalid report id");
    const existing = await db.savedReport.findUnique({ where: { id: parsedId.data }, select: { id: true, createdById: true } });
    if (!existing) fail("Report not found");
    if (existing.createdById && existing.createdById !== user.id && !user.permissions.includes("users:manage")) {
      fail("Only the creator can modify this report.");
    }
    await db.savedReport.update({ where: { id: existing.id }, data });
    id = existing.id;
    await audit(user.id, "report.update", { type: "SavedReport", id }, { name: data.name });
  } else {
    if ((await db.savedReport.count()) >= MAX_SAVED_REPORTS) fail("Too many saved reports; delete some first.");
    const created = await db.savedReport.create({ data: { ...data, createdById: user.id }, select: { id: true } });
    id = created.id;
    await audit(user.id, "report.create", { type: "SavedReport", id }, { name: data.name });
  }
  revalidatePath("/admin/reports");
  redirect(`/admin/reports?report=${encodeURIComponent(id)}`);
}

export async function deleteReport(formData: FormData): Promise<void> {
  const user = await requirePermission("reports:read");
  const id = reportIdSchema.safeParse(formData.get("id"));
  if (!id.success) fail("Invalid report id");
  const row = await db.savedReport.findUnique({ where: { id: id.data }, select: { id: true, name: true, createdById: true } });
  if (!row) redirect("/admin/reports");
  // Creator, or someone allowed to manage users, may delete.
  if (row.createdById && row.createdById !== user.id && !user.permissions.includes("users:manage")) {
    fail("Only the creator can delete this report.");
  }
  await db.savedReport.delete({ where: { id: row.id } });
  await audit(user.id, "report.delete", { type: "SavedReport", id: row.id }, { name: row.name });
  revalidatePath("/admin/reports");
  redirect("/admin/reports");
}
