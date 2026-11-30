import { db } from "@/lib/db";
import { decryptJson, maskSecret } from "@/lib/crypto";
import { providersFor, type CredentialField, type ProviderDef, type SettingField, type VaultCategory } from "@/lib/integrations/providers";

export type CredentialView = CredentialField & { isSet: boolean; display: string };
export type ProviderView = {
  provider: string;
  category: VaultCategory;
  label: string;
  description: string;
  isActive: boolean;
  credentials: CredentialView[];
  settingFields: readonly SettingField[];
  settings: Record<string, string>;
};

function view(
  def: ProviderDef,
  row: { isActive: boolean; encryptedCredentials: string | null; settingsJson: unknown } | undefined,
): ProviderView {
  let creds: Record<string, string> = {};
  if (row?.encryptedCredentials) {
    try {
      creds = decryptJson<Record<string, string>>(row.encryptedCredentials);
    } catch {
      creds = {};
    }
  }
  const sj = (row?.settingsJson as Record<string, unknown> | null) ?? {};
  return {
    provider: def.provider,
    category: def.category,
    label: def.label,
    description: def.description,
    isActive: row?.isActive ?? false,
    // Only masked values leave the server; non-secret fields are shown as stored.
    credentials: def.credentials.map((f) => {
      const v = creds[f.key];
      return { ...f, isSet: !!v, display: v ? (f.secret ? (v.length >= 16 ? maskSecret(v) : "****") : v) : "" };
    }),
    settingFields: def.settings,
    settings: Object.fromEntries(Object.entries(sj).map(([k, v]) => [k, String(v)])),
  };
}

/** Server-only loader for the settings UI. Returns masked values only. */
export async function loadIntegrations(category: VaultCategory): Promise<ProviderView[]> {
  const rows = await db.integrationConfig.findMany({ where: { category } });
  return providersFor(category).map((def) => view(def, rows.find((r) => r.provider === def.provider)));
}
