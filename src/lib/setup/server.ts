import bcrypt from "bcryptjs";
import { db } from "@/lib/db";
import type { Prisma } from "@/generated/prisma/client";
import { PERMISSIONS, ROLE_PERMISSIONS, expandPermissions } from "@/lib/rbac";
import { STORE_PROFILE_KEY, DEFAULT_STORE_PROFILE, storeProfileSchema } from "@/lib/store-profile/schema";
import { COUNTRIES, decideSetup, type SetupDecision } from "./guards";

const ADVISORY_LOCK_KEY = 7_283_140_011; // arbitrary constant: serialises concurrent first-run setups

const activeStaffWhere: Prisma.UserWhereInput = {
  isActive: true,
  OR: [{ role: { name: { not: "CUSTOMER" } } }, { extraRoles: { some: { role: { name: { not: "CUSTOMER" } } } } }],
};

export async function adminExists(): Promise<boolean> {
  return (await db.user.count({ where: activeStaffWhere })) > 0;
}

/** Never throws. Used by the page, the actions and /api/health. */
export async function getSetupDecision(): Promise<SetupDecision> {
  let exists = false;
  let dbOk = true;
  try {
    exists = await adminExists();
  } catch {
    dbOk = false;
  }
  return decideSetup({
    adminExists: exists,
    dbOk,
    isProduction: process.env.NODE_ENV === "production",
    tokenConfigured: !!process.env.SETUP_TOKEN?.trim(),
    authSecretSet: !!process.env.AUTH_SECRET,
  });
}

export type FirstAdminInput = {
  name: string;
  email: string;
  password: string;
  storeName: string;
  supportEmail?: string;
  country: string;
  loadSamples: boolean;
};

export class SetupClosedError extends Error {}
export class EmailTakenError extends Error {}

/** Creates roles, the SUPER_ADMIN, store profile and commerce defaults atomically. */
export async function createFirstAdmin(i: FirstAdminInput): Promise<{ userId: string }> {
  const c = COUNTRIES.find((x) => x.code === i.country) ?? COUNTRIES[0];
  const passwordHash = await bcrypt.hash(i.password, 12); // before the transaction: keep the lock window short
  const profile = storeProfileSchema.parse({
    ...DEFAULT_STORE_PROFILE,
    name: i.storeName,
    email: i.supportEmail || undefined,
    address: { country: c.code },
  });

  return db.$transaction(
    async (tx) => {
      await tx.$executeRaw`SELECT pg_advisory_xact_lock(${ADVISORY_LOCK_KEY})`;
      if ((await tx.user.count({ where: activeStaffWhere })) > 0) throw new SetupClosedError();

      await tx.permission.createMany({ data: PERMISSIONS.map((key) => ({ key })), skipDuplicates: true });
      const perms = await tx.permission.findMany();
      for (const name of Object.keys(ROLE_PERMISSIONS)) {
        const role = await tx.role.upsert({ where: { name }, update: { isSystem: true }, create: { name, isSystem: true } });
        const allowed = new Set(expandPermissions(name));
        await tx.rolePermission.createMany({
          data: perms.filter((p) => allowed.has(p.key as never)).map((p) => ({ roleId: role.id, permissionId: p.id })),
          skipDuplicates: true,
        });
      }

      if (await tx.user.findUnique({ where: { email: i.email }, select: { id: true } })) throw new EmailTakenError();
      const superRole = await tx.role.findUniqueOrThrow({ where: { name: "SUPER_ADMIN" } });
      const user = await tx.user.create({
        data: { email: i.email, name: i.name, passwordHash, roleId: superRole.id, emailVerifiedAt: new Date() },
      });

      const value = profile as object;
      await tx.storeSetting.upsert({ where: { key: STORE_PROFILE_KEY }, update: { value }, create: { key: STORE_PROFILE_KEY, value } });

      if ((await tx.market.count()) === 0) {
        await tx.market.create({
          data: { name: c.name, handle: c.name.toLowerCase().replace(/[^a-z0-9]+/g, "-"), countries: [c.code], currency: c.currency, isPrimary: true, includesTax: c.code === "IN" },
        });
      }
      if (i.loadSamples) {
        if ((await tx.shippingZone.count()) === 0) {
          const rates =
            c.code === "IN"
              ? [
                  { name: "Standard", type: "FLAT" as const, pricePaise: 4900, etaMinDays: 3, etaMaxDays: 7, position: 0 },
                  { name: "Free shipping", type: "FREE" as const, pricePaise: 0, minSubtotalPaise: 99900, etaMinDays: 3, etaMaxDays: 7, position: 1 },
                ]
              : [{ name: "Standard", type: "FLAT" as const, pricePaise: 0, etaMinDays: 5, etaMaxDays: 10, position: 0 }];
          await tx.shippingZone.create({ data: { name: c.name, countries: [c.code], rates: { create: rates } } });
        }
        if (c.code === "IN" && (await tx.taxRule.count()) === 0) {
          await tx.taxRule.create({ data: { name: "GST 18%", country: "IN", rateBp: 1800, inclusive: true } });
        }
      }

      // No secrets or personal data in the audit trail.
      await tx.auditLog.create({
        data: { userId: user.id, action: "setup.completed", entityType: "User", entityId: user.id, metadata: { country: c.code, samples: i.loadSamples } },
      });
      return { userId: user.id };
    },
    { timeout: 30_000, maxWait: 10_000 },
  );
}
