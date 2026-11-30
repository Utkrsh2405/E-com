import type { IntegrationCategory } from "@/generated/prisma/client";
import { db } from "@/lib/db";
import { decryptJson } from "@/lib/crypto";

export type ResolvedIntegration = {
  provider: string;
  category: IntegrationCategory;
  credentials: Record<string, string>;
  settings: Record<string, unknown>;
};

function resolve(row: {
  provider: string;
  category: IntegrationCategory;
  encryptedCredentials: string | null;
  settingsJson: unknown;
}): ResolvedIntegration {
  return {
    provider: row.provider,
    category: row.category,
    credentials: row.encryptedCredentials ? decryptJson<Record<string, string>>(row.encryptedCredentials) : {},
    settings: (row.settingsJson as Record<string, unknown> | null) ?? {},
  };
}

/** Server-only. Returns decrypted credentials for one ACTIVE integration, or null. */
export async function getActiveIntegration(category: IntegrationCategory, provider: string) {
  const row = await db.integrationConfig.findUnique({ where: { provider_category: { provider, category } } });
  return row?.isActive ? resolve(row) : null;
}

/** Server-only. All active integrations in a category (e.g. every enabled payment method at checkout). */
export async function listActiveIntegrations(category: IntegrationCategory) {
  const rows = await db.integrationConfig.findMany({ where: { category, isActive: true } });
  return rows.map(resolve);
}
