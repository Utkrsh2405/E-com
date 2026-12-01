// DB-side helpers for account creation and social sign-in resolution.
import { db } from "@/lib/db";
import type { AuthMethodSettings } from "./settings-types";
import { decideSocialSignIn, safeHttpsImage, type SocialDenyCode, type SocialUser } from "./policy";
import { isStaffRoles } from "./permissions-core";

type UserWithRoles = {
  id: string;
  email: string;
  isActive: boolean;
  role: { name: string };
  extraRoles: { role: { name: string } }[];
};

const include = { role: { select: { name: true } }, extraRoles: { select: { role: { select: { name: true } } } } } as const;

export function toSocialUser(u: UserWithRoles): SocialUser {
  return {
    id: u.id,
    email: u.email,
    isActive: u.isActive,
    isStaff: isStaffRoles([u.role.name, ...u.extraRoles.map((e) => e.role.name)]),
  };
}

/**
 * Make sure a Customer row exists and is linked to this user. An existing guest-order customer (same email) is adopted
 * ONLY when the email is verified: otherwise anyone could register a victim's address and read their orders.
 */
export async function ensureCustomer(userId: string, email: string, name: string | null, verified = false) {
  const existing = await db.customer.findUnique({ where: { email } });
  if (existing) {
    if (!existing.userId && verified) await db.customer.update({ where: { id: existing.id }, data: { userId, name: existing.name ?? name } });
    return;
  }
  await db.customer.create({ data: { userId, email, name } }).catch(() => {});
}

export type SocialResult = { ok: true; userId: string } | { ok: false; code: SocialDenyCode | "social_failed"; staff: boolean };

export async function resolveSocialSignIn(input: {
  provider: "google" | "facebook";
  providerAccountId: string;
  email: string | null;
  emailVerified: boolean;
  name: string | null;
  image: string | null;
  settings: AuthMethodSettings;
}): Promise<SocialResult> {
  const { provider, providerAccountId, settings } = input;
  const email = input.email?.toLowerCase().trim() || null;
  if (!providerAccountId) return { ok: false, code: "social_failed", staff: false };

  const link = await db.authAccount.findUnique({
    where: { provider_providerAccountId: { provider, providerAccountId } },
    include: { user: { include } },
  });
  const emailUser = !link && email ? await db.user.findUnique({ where: { email }, include }) : null;

  const decision = decideSocialSignIn({
    provider,
    email,
    emailVerified: input.emailVerified,
    accountUser: link ? toSocialUser(link.user) : null,
    emailUser: emailUser ? toSocialUser(emailUser) : null,
    settings,
  });

  if (decision.action === "deny") {
    const staff = link ? toSocialUser(link.user).isStaff : emailUser ? toSocialUser(emailUser).isStaff : false;
    return { ok: false, code: decision.code, staff };
  }
  if (decision.action === "signin") return { ok: true, userId: decision.userId };

  const image = safeHttpsImage(input.image);
  if (decision.action === "link") {
    const u = emailUser!;
    const wasVerified = !!(await db.user.findUnique({ where: { id: u.id }, select: { emailVerifiedAt: true } }))?.emailVerifiedAt;
    if (!wasVerified && !toSocialUser(emailUser!).isStaff) {
      // Pre-registration squatting defence: the local account was never proven to belong to the mailbox owner, who has
      // now proven it via the provider. Drop everything the squatter could hold (password, other links, live sessions).
      await db.$transaction([
        db.authAccount.deleteMany({ where: { userId: u.id } }),
        db.user.update({ where: { id: u.id }, data: { passwordHash: null, passwordChangedAt: new Date() } }),
      ]);
    }
    await db.authAccount.create({ data: { userId: decision.userId, provider, providerAccountId, email } });
    // Provider verified the email: record it, and fill an empty avatar/name only.
    await db.user.update({
      where: { id: u.id },
      data: { emailVerifiedAt: input.emailVerified ? new Date() : undefined },
    });
    if (input.emailVerified) await ensureCustomer(u.id, email!, null, true);
    if (image) await db.user.updateMany({ where: { id: u.id, image: null }, data: { image } });
    await db.auditLog.create({ data: { userId: u.id, action: "auth.social_linked", metadata: { provider } } }).catch(() => {});
    return { ok: true, userId: u.id };
  }

  // create: always a CUSTOMER.
  const role = await db.role.findUnique({ where: { name: "CUSTOMER" }, select: { id: true } });
  if (!role || !email) return { ok: false, code: "social_failed", staff: false };
  try {
    const user = await db.user.create({
      data: {
        email,
        name: input.name?.trim().slice(0, 120) || null,
        image,
        roleId: role.id,
        emailVerifiedAt: input.emailVerified ? new Date() : null,
        accounts: { create: { provider, providerAccountId, email } },
      },
    });
    await ensureCustomer(user.id, email, user.name, input.emailVerified);
    await db.auditLog.create({ data: { userId: user.id, action: "auth.social_signup", metadata: { provider } } }).catch(() => {});
    return { ok: true, userId: user.id };
  } catch {
    return { ok: false, code: "social_failed", staff: false };
  }
}
