"use server";
import { getPublicOrigin } from "@/lib/request-origin";

import { revalidatePath } from "next/cache";
import bcrypt from "bcryptjs";
import { z } from "zod";
import { db } from "@/lib/db";
import { audit, requirePermission } from "@/lib/guard";
import { limitBy } from "@/lib/rate-limit";
import { getStorage } from "@/lib/media";
import { getEffectivePermissions } from "@/lib/auth/permissions";
import { inviteEmail, isMailConfigured, sendMail } from "@/lib/mail";
import { avatarKeyFromUrl } from "./avatar";
import { listRoleViews } from "./data";
import {
  checkCanManageTarget, checkRoleSetAssignment, lastSuperAdminViolation, SUPER_ADMIN, type Actor,
} from "./guards";
import { sendOtpEmail } from "./otp-mail";
import { generateTempPassword } from "./temp-password";
import type { FormState } from "./types";

// ---------- helpers ----------

type ActorCtx = Actor & { id: string };

/** users:manage is required for everything here; effective roles/permissions are re-read from the DB (not the JWT). */
async function actorCtx(): Promise<ActorCtx> {
  const u = await requirePermission("users:manage");
  if (!(await limitBy("users:admin", u.id, 120, 600))) throw new Error("Too many requests");
  const eff = await getEffectivePermissions(u.id);
  if (!eff.permissions.includes("users:manage")) throw new Error("Forbidden");
  return { id: u.id, roles: eff.roles, permissions: eff.permissions };
}

const idSchema = z.string().min(1).max(64).regex(/^[A-Za-z0-9_-]+$/);
const fail = (error: string): FormState => ({ error });
const maskEmail = (e: string) => e.replace(/^(.).*(@.*)$/, "$1***$2");

const SUPER_WHERE = { OR: [{ role: { name: SUPER_ADMIN } }, { extraRoles: { some: { role: { name: SUPER_ADMIN } } } }] };

async function loadTarget(id: string) {
  const u = await db.user.findUnique({
    where: { id },
    select: {
      id: true, email: true, name: true, image: true, isActive: true, passwordHash: true,
      role: { select: { id: true, name: true } },
      extraRoles: { select: { role: { select: { id: true, name: true } } } },
    },
  });
  if (!u) return null;
  const eff = await getEffectivePermissions(u.id);
  return { ...u, eff, roleNames: [u.role.name, ...u.extraRoles.map((e) => e.role.name)] };
}

type Target = NonNullable<Awaited<ReturnType<typeof loadTarget>>>;

/** Loads the target and applies the manage-target escalation guard. */
async function manageable(actor: ActorCtx, rawId: unknown): Promise<{ target: Target } | { error: FormState }> {
  const id = idSchema.safeParse(rawId);
  if (!id.success) return { error: fail("Invalid user") };
  const target = await loadTarget(id.data);
  if (!target) return { error: fail("User not found") };
  const v = checkCanManageTarget(actor, target.eff);
  if (!v.ok) return { error: fail(v.reason) };
  return { target };
}

// Links in invitation emails: the configured site URL when set, otherwise the address the admin is using right now.
const originOf = () => getPublicOrigin();

class Blocked extends Error {}

async function otherActiveSupers(tx: Pick<typeof db, "user">, exceptId: string) {
  return tx.user.count({ where: { id: { not: exceptId }, isActive: true, ...SUPER_WHERE } });
}

// ---------- invite ----------

const inviteSchema = z.object({
  email: z.string().trim().toLowerCase().email().max(254),
  name: z.string().trim().min(1, "Name is required").max(80),
  primaryRoleId: idSchema,
  extraRoleIds: z.array(idSchema).max(20),
  mode: z.enum(["invite", "temp"]),
});

export async function inviteUser(_prev: FormState, formData: FormData): Promise<FormState> {
  const actor = await actorCtx();
  const parsed = inviteSchema.safeParse({
    email: formData.get("email"),
    name: formData.get("name"),
    primaryRoleId: formData.get("primaryRoleId"),
    extraRoleIds: formData.getAll("extraRoleIds"),
    mode: formData.get("mode"),
  });
  if (!parsed.success) {
    const fieldErrors: Record<string, string> = {};
    for (const i of parsed.error.issues) fieldErrors[String(i.path[0] ?? "form")] = i.message;
    return { error: "Check the highlighted fields.", fieldErrors };
  }
  const d = parsed.data;
  const extraIds = [...new Set(d.extraRoleIds)].filter((r) => r !== d.primaryRoleId);
  const roles = await listRoleViews([d.primaryRoleId, ...extraIds]);
  if (roles.length !== extraIds.length + 1) return fail("One of the selected roles no longer exists.");
  const verdict = checkRoleSetAssignment(actor, roles);
  if (!verdict.ok) return fail(verdict.reason);
  if (await db.user.findUnique({ where: { email: d.email }, select: { id: true } })) {
    return { error: "A user with this email already exists.", fieldErrors: { email: "Already in use" } };
  }
  if (d.mode === "invite" && !(await isMailConfigured())) {
    return fail("No email provider is configured. Set one up under Settings, or choose a temporary password.");
  }

  const temp = d.mode === "temp" ? generateTempPassword() : null;
  const passwordHash = temp ? await bcrypt.hash(temp, 12) : null;
  let user;
  try {
    user = await db.user.create({
      data: {
        email: d.email,
        name: d.name,
        roleId: d.primaryRoleId,
        passwordHash,
        isActive: true,
        extraRoles: { create: extraIds.map((roleId) => ({ roleId })) },
      },
      select: { id: true },
    });
  } catch {
    return fail("Could not create the user (the email may already exist).");
  }
  const names = roles.map((r) => r.name);
  await audit(actor.id, "user.invited", { type: "User", id: user.id }, { mode: d.mode, primaryRole: roles[0]?.name, roles: names });
  if (temp) {
    // Documented convention: there is no must-change flag in the schema, so an audit row marks the password as
    // temporary; /admin/profile and /account/security show a banner until the user changes it.
    await audit(actor.id, "user.temp_password_issued", { type: "User", id: user.id });
  }
  revalidatePath("/admin/users");

  if (temp) return { ok: true, secret: temp, message: `User created. Share this temporary password with ${d.name} securely.` };

  const base = await originOf();
  const invite = await sendMail({ to: d.email, ...inviteEmail(d.name, base ? `${base}/account/forgot-password` : undefined) });
  const otp = await sendOtpEmail(d.email, "RESET_PASSWORD");
  if (!invite.ok || otp !== "sent") {
    return { ok: true, message: "User created, but the invitation email could not be sent. Use \"Send password reset code\" on the user page to retry." };
  }
  return { ok: true, message: "Invitation sent. The user can set a password with the emailed one-time code." };
}

// ---------- edit details ----------

const detailsSchema = z.object({
  name: z.string().trim().min(1, "Name is required").max(80),
  email: z.string().trim().toLowerCase().email("Enter a valid email").max(254),
});

export async function updateUserDetails(_prev: FormState, formData: FormData): Promise<FormState> {
  const actor = await actorCtx();
  const m = await manageable(actor, formData.get("id"));
  if ("error" in m) return m.error;
  const { target } = m;
  const parsed = detailsSchema.safeParse({ name: formData.get("name"), email: formData.get("email") });
  if (!parsed.success) {
    const fieldErrors: Record<string, string> = {};
    for (const i of parsed.error.issues) fieldErrors[String(i.path[0] ?? "form")] = i.message;
    return { error: "Check the highlighted fields.", fieldErrors };
  }
  const emailChanged = parsed.data.email !== target.email;
  if (emailChanged) {
    const clash = await db.user.findUnique({ where: { email: parsed.data.email }, select: { id: true } });
    if (clash && clash.id !== target.id) return { error: "That email is already in use.", fieldErrors: { email: "Already in use" } };
  }
  try {
    await db.user.update({
      where: { id: target.id },
      data: {
        name: parsed.data.name,
        // Changing someone's email is treated like a credential change: unverify it and end their sessions.
        ...(emailChanged ? { email: parsed.data.email, emailVerifiedAt: null, passwordChangedAt: new Date() } : {}),
      },
    });
  } catch {
    return fail("Could not save (email may already be in use).");
  }
  await audit(actor.id, "user.updated", { type: "User", id: target.id }, {
    nameChanged: parsed.data.name !== (target.name ?? ""),
    emailChanged,
    ...(emailChanged ? { from: maskEmail(target.email), to: maskEmail(parsed.data.email) } : {}),
  });
  revalidatePath("/admin/users");
  revalidatePath(`/admin/users/${target.id}`);
  return { ok: true, message: emailChanged ? "Saved. The user was signed out and must verify the new email." : "Saved." };
}

// ---------- roles ----------

const rolesSchema = z.object({ primaryRoleId: idSchema, extraRoleIds: z.array(idSchema).max(20) });

export async function updateUserRoles(_prev: FormState, formData: FormData): Promise<FormState> {
  const actor = await actorCtx();
  const m = await manageable(actor, formData.get("id"));
  if ("error" in m) return m.error;
  const { target } = m;
  if (target.id === actor.id) return fail("You cannot change your own roles. Ask another administrator.");
  const parsed = rolesSchema.safeParse({ primaryRoleId: formData.get("primaryRoleId"), extraRoleIds: formData.getAll("extraRoleIds") });
  if (!parsed.success) return fail("Invalid roles");
  const extraIds = [...new Set(parsed.data.extraRoleIds)].filter((r) => r !== parsed.data.primaryRoleId);
  const roles = await listRoleViews([parsed.data.primaryRoleId, ...extraIds]);
  if (roles.length !== extraIds.length + 1) return fail("One of the selected roles no longer exists.");
  const verdict = checkRoleSetAssignment(actor, roles);
  if (!verdict.ok) return fail(verdict.reason);
  const newNames = roles.map((r) => r.name);
  const before = target.roleNames;

  try {
    await db.$transaction(
      async (tx) => {
        const violation = lastSuperAdminViolation({
          targetIsActiveSuper: target.isActive && before.includes(SUPER_ADMIN),
          targetStaysActiveSuper: target.isActive && newNames.includes(SUPER_ADMIN),
          otherActiveSuperCount: await otherActiveSupers(tx, target.id),
        });
        if (violation) throw new Blocked("There must always be at least one active SUPER_ADMIN.");
        await tx.user.update({ where: { id: target.id }, data: { roleId: parsed.data.primaryRoleId } });
        await tx.userRole.deleteMany({ where: { userId: target.id } });
        if (extraIds.length) await tx.userRole.createMany({ data: extraIds.map((roleId) => ({ userId: target.id, roleId })) });
      },
      { isolationLevel: "Serializable" },
    );
  } catch (e) {
    return fail(e instanceof Blocked ? e.message : "Could not update roles. Please retry.");
  }
  await audit(actor.id, "user.roles_changed", { type: "User", id: target.id }, {
    before, after: newNames, primaryBefore: target.role.name, primaryAfter: roles[0]?.name,
  });
  revalidatePath("/admin/users");
  revalidatePath(`/admin/users/${target.id}`);
  return { ok: true, message: "Roles updated. They take effect within about a minute." };
}

// ---------- activation / sessions / reset ----------

export async function setUserActive(_prev: FormState, formData: FormData): Promise<FormState> {
  const actor = await actorCtx();
  const m = await manageable(actor, formData.get("id"));
  if ("error" in m) return m.error;
  const { target } = m;
  const active = formData.get("active") === "1";
  if (target.id === actor.id && !active) return fail("You cannot deactivate yourself.");
  try {
    await db.$transaction(
      async (tx) => {
        const violation = lastSuperAdminViolation({
          targetIsActiveSuper: target.isActive && target.roleNames.includes(SUPER_ADMIN),
          targetStaysActiveSuper: active && target.roleNames.includes(SUPER_ADMIN),
          otherActiveSuperCount: await otherActiveSupers(tx, target.id),
        });
        if (violation) throw new Blocked("You cannot deactivate the last active SUPER_ADMIN.");
        await tx.user.update({ where: { id: target.id }, data: { isActive: active } });
      },
      { isolationLevel: "Serializable" },
    );
  } catch (e) {
    return fail(e instanceof Blocked ? e.message : "Could not update the user. Please retry.");
  }
  await audit(actor.id, active ? "user.activated" : "user.deactivated", { type: "User", id: target.id }, { roles: target.roleNames });
  revalidatePath("/admin/users");
  revalidatePath(`/admin/users/${target.id}`);
  return { ok: true, message: active ? "User activated." : "User deactivated. Their sessions end within about a minute." };
}

export async function forceSignOut(_prev: FormState, formData: FormData): Promise<FormState> {
  const actor = await actorCtx();
  const m = await manageable(actor, formData.get("id"));
  if ("error" in m) return m.error;
  await db.user.update({ where: { id: m.target.id }, data: { passwordChangedAt: new Date() } });
  await audit(actor.id, "user.force_signout", { type: "User", id: m.target.id });
  revalidatePath(`/admin/users/${m.target.id}`);
  return { ok: true, message: "All sessions will end within about a minute." };
}

export async function sendResetCode(_prev: FormState, formData: FormData): Promise<FormState> {
  const actor = await actorCtx();
  const m = await manageable(actor, formData.get("id"));
  if ("error" in m) return m.error;
  if (!m.target.isActive) return fail("Activate the user first.");
  if (!(await isMailConfigured())) return fail("No email provider is configured.");
  const res = await sendOtpEmail(m.target.email, "RESET_PASSWORD");
  if (res === "throttled") return fail("A code was sent recently. Wait a minute and try again.");
  if (res === "mail_failed") return fail("The email could not be sent.");
  await audit(actor.id, "user.password_reset_sent", { type: "User", id: m.target.id });
  return { ok: true, message: "Reset code emailed. The user can use Forgot password to set a new one." };
}

// ---------- social accounts / avatar ----------

export async function unlinkSocialAccount(_prev: FormState, formData: FormData): Promise<FormState> {
  const actor = await actorCtx();
  const accountId = idSchema.safeParse(formData.get("accountId"));
  if (!accountId.success) return fail("Invalid account");
  const acct = await db.authAccount.findUnique({ where: { id: accountId.data }, select: { id: true, userId: true, provider: true } });
  if (!acct) return fail("Account not found");
  const m = await manageable(actor, acct.userId);
  if ("error" in m) return m.error;
  const others = await db.authAccount.count({ where: { userId: acct.userId, id: { not: acct.id } } });
  if (!m.target.passwordHash && others === 0) return fail("This is the user's only sign-in method. Set a password first.");
  await db.authAccount.delete({ where: { id: acct.id } });
  await audit(actor.id, "user.social_unlinked", { type: "User", id: acct.userId }, { provider: acct.provider });
  revalidatePath(`/admin/users/${acct.userId}`);
  return { ok: true, message: "Account unlinked." };
}

export async function removeUserAvatar(_prev: FormState, formData: FormData): Promise<FormState> {
  const actor = await actorCtx();
  const m = await manageable(actor, formData.get("id"));
  if ("error" in m) return m.error;
  const key = avatarKeyFromUrl(m.target.image, m.target.id);
  await db.user.update({ where: { id: m.target.id }, data: { image: null } });
  if (key) await getStorage().then((st) => st.delete(key)).catch(() => {});
  await audit(actor.id, "user.avatar_removed", { type: "User", id: m.target.id });
  revalidatePath(`/admin/users/${m.target.id}`);
  revalidatePath("/admin/users");
  return { ok: true, message: "Photo removed." };
}

// ---------- delete (only when there is no history; otherwise deactivate) ----------

export async function deleteUser(_prev: FormState, formData: FormData): Promise<FormState> {
  const actor = await actorCtx();
  const m = await manageable(actor, formData.get("id"));
  if ("error" in m) return m.error;
  const { target } = m;
  if (target.id === actor.id) return fail("You cannot delete yourself.");
  if (formData.get("confirm") !== target.email) return fail("Type the user's email to confirm.");
  const [auditCount, orderCount] = await Promise.all([
    db.auditLog.count({ where: { userId: target.id } }),
    db.order.count({ where: { customer: { userId: target.id } } }),
  ]);
  if (auditCount > 0 || orderCount > 0) return fail("This user has activity history. Deactivate the account instead.");
  try {
    await db.$transaction(
      async (tx) => {
        const violation = lastSuperAdminViolation({
          targetIsActiveSuper: target.isActive && target.roleNames.includes(SUPER_ADMIN),
          targetStaysActiveSuper: false,
          otherActiveSuperCount: await otherActiveSupers(tx, target.id),
        });
        if (violation) throw new Blocked("You cannot delete the last active SUPER_ADMIN.");
        await tx.user.delete({ where: { id: target.id } });
      },
      { isolationLevel: "Serializable" },
    );
  } catch (e) {
    return fail(e instanceof Blocked ? e.message : "Could not delete the user. Deactivate instead.");
  }
  const key = avatarKeyFromUrl(target.image, target.id);
  if (key) await getStorage().then((st) => st.delete(key)).catch(() => {});
  await audit(actor.id, "user.deleted", { type: "User", id: target.id }, { roles: target.roleNames });
  revalidatePath("/admin/users");
  return { ok: true, message: "User deleted." };
}
