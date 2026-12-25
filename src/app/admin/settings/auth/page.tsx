import { isPublicSiteUrl } from "@/lib/site-url";
import { getRequestOrigin } from "@/lib/request-origin";
import { Suspense } from "react";
import { Alert, PageHeader } from "@/components/ui";
import { Breadcrumbs } from "@/components/ui/content";
import { CopyField } from "@/components/admin/settings/CopyField";
import { requirePermission } from "@/lib/guard";
import { db } from "@/lib/db";
import { getAuthSettings } from "@/lib/auth/settings";
import { buildRedirectUri, normalizeAuthSettings } from "@/lib/auth/settings-validate";
import { loadIntegrations } from "../load";
import ProviderCard from "../provider-card";
import type { ProviderView } from "../load";
import AuthSettingsForm from "./auth-settings-form";

export default function AuthSettingsPage() {
  return (
    <Suspense fallback={<p className="text-sm text-muted">Loading...</p>}>
      <Content />
    </Suspense>
  );
}

const link = "text-accent underline";

// Credentials count as saved when the vault row is complete, or when env vars supply them (no vault credentials).
function statusOf(p: ProviderView | undefined, resolvedOk: boolean) {
  const saved = !!p && p.credentials.every((c) => !c.required || c.isSet) && p.settingFields.every((f) => !f.required || !!p.settings[f.key]);
  if (saved) return { credentialsSaved: true, providerActive: p.isActive };
  const vaultEmpty = !p || !p.credentials.some((c) => c.isSet);
  return { credentialsSaved: vaultEmpty && resolvedOk, providerActive: vaultEmpty && resolvedOk };
}

async function Content() {
  await requirePermission("integrations:manage");
  const [row, providers, mail, resolved] = await Promise.all([
    db.integrationConfig.findUnique({ where: { provider_category: { provider: "auth-settings", category: "AUTH" } } }),
    loadIntegrations("AUTH"),
    db.integrationConfig.findFirst({ where: { category: "EMAIL", isActive: true } }),
    getAuthSettings(),
  ]);
  const initial = normalizeAuthSettings(row?.settingsJson);
  // The address you are using right now, so the redirect URIs below are always the ones that will work for this site.
  const siteUrl = await getRequestOrigin();
  const google = providers.find((p) => p.provider === "google");
  const facebook = providers.find((p) => p.provider === "facebook");

  return (
    <div className="space-y-8">
      <div>
        <Breadcrumbs items={[{ label: "Settings", href: "/admin/settings" }, { label: "Sign-in & accounts" }]} />
        <PageHeader title="Sign-in & accounts" description="Control how customers and staff sign in, and connect Google and Meta login." />
      </div>

      {(() => {
        const g = statusOf(google, !!resolved.google);
        const m = statusOf(facebook, !!resolved.facebook);
        return (
          <AuthSettingsForm
            key={`${g.credentialsSaved}${g.providerActive}${m.credentialsSaved}${m.providerActive}${!!mail}`}
            initial={initial}
            mailConfigured={!!mail}
            google={g}
            meta={m}
          />
        );
      })()}

      <section aria-labelledby="social" className="space-y-4">
        <div>
          <h2 id="social" className="text-lg font-semibold text-text">
            Social sign-in credentials
          </h2>
          <p className="mt-1 text-sm text-muted">
            Secrets are encrypted at rest and never shown again. If a provider has no credentials saved here, the AUTH_GOOGLE_ID / AUTH_GOOGLE_SECRET and
            AUTH_FACEBOOK_ID / AUTH_FACEBOOK_SECRET environment variables are used instead.
          </p>
        </div>
        <div className="grid grid-cols-1 items-start gap-4 lg:grid-cols-2">
          {google && (
            <div className="space-y-4">
              <ProviderCard p={google} />
              <CopyField id="google-redirect" label="Authorized redirect URI" value={buildRedirectUri(siteUrl, "google")} />
              <ol className="list-decimal space-y-1 pl-5 text-[13px] text-muted">
                <li>
                  Open{" "}
                  <a className={link} href="https://console.cloud.google.com/apis/credentials" target="_blank" rel="noopener noreferrer">
                    Google Cloud Console &gt; Credentials
                  </a>
                  .
                </li>
                <li>Create credentials &gt; OAuth client ID &gt; Web application.</li>
                <li>Paste the redirect URI above under Authorized redirect URIs.</li>
                <li>Copy the Client ID and Client secret into this card and save. Then turn on the Google switch above.</li>
              </ol>
            </div>
          )}
          {facebook && (
            <div className="space-y-4">
              <ProviderCard p={facebook} />
              <CopyField id="meta-redirect" label="Valid OAuth redirect URI" value={buildRedirectUri(siteUrl, "facebook")} />
              <ol className="list-decimal space-y-1 pl-5 text-[13px] text-muted">
                <li>
                  Open{" "}
                  <a className={link} href="https://developers.facebook.com/apps/" target="_blank" rel="noopener noreferrer">
                    Meta for Developers &gt; My Apps
                  </a>{" "}
                  and create or pick an app.
                </li>
                <li>Add the Facebook Login product, then open its Settings.</li>
                <li>Paste the redirect URI above under Valid OAuth Redirect URIs.</li>
                <li>Copy the App ID and App secret (App settings &gt; Basic) into this card and save. Then turn on the Facebook switch above.</li>
              </ol>
            </div>
          )}
        </div>
        {!isPublicSiteUrl(siteUrl) && (
          <Alert tone="warning">
            You are viewing this on {siteUrl}, so the redirect URIs above use that address. Open this page on your live https site to get the
            addresses to paste into Google and Meta.
          </Alert>
        )}
      </section>
    </div>
  );
}
