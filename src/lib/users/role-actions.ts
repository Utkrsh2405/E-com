"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { db } from "@/lib/db";
import { audit, requirePermission } from "@/lib/guard";
import { limitBy } from "@/lib/rate-limit";
import { PERMISSIONS, ROLE_PERMISSIONS } from "@/lib/rbac";
import { getEffectivePermissions } from "@/lib/auth/permissions";
import { getRoleView } from "./data";
import { checkRoleAssignment, checkRolePermissionGrant, validateRoleName, type Actor } from "./guards";
import type { FormState } from "./types";

type ActorCtx = Actor & { id: string };

async function actorCtx(): Promise<ActorCtx> {
  const u = await requirePermission("users:manage");
  if (!(await limitBy("roles:admin", u.id, 60, 600))) throw new Error("Too many requests");
  const eff = await getEffectivePermissions(u.id);
  if (!eff.permissions.includes("users:manage")) throw new Error("Forbidden");
  return { id: u.id, roles: eff.roles, permissions: eff.permissions };
}

const idSchema = z.string().min(1).max(64).regex(/^[A-Za-z0-9_-]+$/);
const RESERVED = Object.keys(ROLE_PERMISSIONS);

const roleSchema = z.object({
  id: idSchema.optional(),
  name: z.string().trim(),
  description: z.string().trim().max(200).optional(),
  permissions: z.array(z.enum(PERMISSIONS as unknown as [string, ...string[]])).max(PERMISSIONS.length),
});

/** Replace a role's permission rows (creating Permission rows from rbac.ts when missing). */
async function writePermissions(tx: Pick<typeof db, "permission" | "rolePermission">, roleId: string, keys: string[]) {
  await tx.permission.createMany({ data: PERMISSIONS.map((key) => ({ key })), skipDuplicates: true });
  const perms = await tx.permission.findMany({ where: { key: { in: keys } }, select: { id: true } });
  await tx.rolePermission.deleteMany({ where: { roleId } });
  if (perms.length) await tx.rolePermission.createMany({ data: perms.map((p) => ({ roleId, permissionId: p.id })) });
}

export async function saveRole(_prev: FormState, formData: FormData): Promise<FormState> {
  const actor = await actorCtx();
  const parsed = roleSchema.safeParse({
    id: formData.get("id") || undefined,
    name: formData.get("name") ?? "",
    description: (formData.get("description") as string | null) || undefined,
    permissions: [...new Set(formData.getAll("permissions").map(String))],
  });
  if (!parsed.success) return { error: "Invalid input. Check the name and permissions." };
  const d = parsed.data;
  const nameErr = validateRoleName(d.name, RESERVED);
  if (nameErr) return { error: nameErr, fieldErrors: { name: nameErr } };
  const grant = checkRolePermissionGrant(actor, d.permissions);
  if (!grant.ok) return { error: grant.reason };

  let existing = null as Awaited<ReturnType<typeof getRoleView>>;
  if (d.id) {
    existing = await getRoleView(d.id);
    if (!existing) return { error: "Role not found" };
    if (existing.isSystem || existing.name in ROLE_PERMISSIONS) return { error: "Built-in roles are read-only." };
    const v = checkRoleAssignment(actor, existing); // cannot edit a role that is above your own level
    if (!v.ok) return { error: v.reason };
  }
  const clash = await db.role.findFirst({
    where: { name: { equals: d.name, mode: "insensitive" }, ...(d.id ? { id: { not: d.id } } : {}) },
    select: { id: true },
  });
  if (clash) return { error: "A role with this name already exists.", fieldErrors: { name: "Already exists" } };

  const roleId = await db.$transaction(async (tx) => {
    const role = d.id
      ? await tx.role.update({ where: { id: d.id }, data: { name: d.name, description: d.description ?? null } })
      : await tx.role.create({ data: { name: d.name, description: d.description ?? null, isSystem: false } });
    await writePermissions(tx, role.id, d.permissions);
    return role.id;
  });
  const before = new Set(existing?.permissions ?? []);
  await audit(actor.id, d.id ? "role.updated" : "role.created", { type: "Role", id: roleId }, {
    name: d.name,
    added: d.permissions.filter((p) => !before.has(p)),
    removed: [...before].filter((p) => !d.permissions.includes(p)),
  });
  revalidatePath("/admin/roles");
  revalidatePath("/admin/users");
  if (!d.id) redirect(`/admin/roles/${roleId}`);
  return { ok: true, message: "Role saved. Changes reach signed-in users within about a minute." };
}

export async function cloneRole(_prev: FormState, formData: FormData): Promise<FormState> {
  const actor = await actorCtx();
  const id = idSchema.safeParse(formData.get("id"));
  if (!id.success) return { error: "Invalid role" };
  const src = await getRoleView(id.data);
  if (!src) return { error: "Role not found" };
  const grant = checkRolePermissionGrant(actor, src.permissions);
  if (!grant.ok) return { error: `You cannot clone this role: ${grant.reason}` };
  let name = `${src.name} copy`.slice(0, 40);
  for (let i = 2; await db.role.findFirst({ where: { name: { equals: name, mode: "insensitive" } }, select: { id: true } }); i++) {
    name = `${src.name.slice(0, 34)} copy ${i}`;
    if (i > 50) return { error: "Too many copies; rename an existing one." };
  }
  const newId = await db.$transaction(async (tx) => {
    const role = await tx.role.create({ data: { name, description: src.description, isSystem: false } });
    await writePermissions(tx, role.id, src.permissions);
    return role.id;
  });
  await audit(actor.id, "role.cloned", { type: "Role", id: newId }, { from: src.name, name });
  revalidatePath("/admin/roles");
  redirect(`/admin/roles/${newId}`);
}

export async function deleteRole(_prev: FormState, formData: FormData): Promise<FormState> {
  const actor = await actorCtx();
  const id = idSchema.safeParse(formData.get("id"));
  if (!id.success) return { error: "Invalid role" };
  const role = await getRoleView(id.data);
  if (!role) return { error: "Role not found" };
  if (role.isSystem || role.name in ROLE_PERMISSIONS) return { error: "Built-in roles cannot be deleted." };
  const v = checkRoleAssignment(actor, role);
  if (!v.ok) return { error: v.reason };
  const [primary, extra] = await Promise.all([db.user.count({ where: { roleId: role.id } }), db.userRole.count({ where: { roleId: role.id } })]);
  if (primary + extra > 0) return { error: `This role is assigned to ${primary + extra} user(s). Reassign them first.` };
  await db.role.delete({ where: { id: role.id } });
  await audit(actor.id, "role.deleted", { type: "Role", id: role.id }, { name: role.name, permissions: role.permissions });
  revalidatePath("/admin/roles");
  redirect("/admin/roles");
}
