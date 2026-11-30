import { Suspense } from "react";
import { ConnectedAccounts } from "@/components/account/ConnectedAccounts";
import { EmailChangeForm } from "@/components/account/EmailChangeForm";
import { PasswordForm } from "@/components/account/PasswordForm";
import { SecurityEvents } from "@/components/account/SecurityEvents";
import { Alert, Card, CardBody, CardHeader, PageHeader } from "@/components/ui";
import { getAuthSettings, getPublicAuthSettings } from "@/lib/auth/settings";
import { hasPendingTempPassword, linkedAccounts, recentSecurityEvents } from "@/lib/users/data";
import { requireAccountUser } from "@/lib/users/session";

async function Security() {
  const user = await requireAccountUser();
  const [settings, pub, accounts, events, temp] = await Promise.all([
    getAuthSettings(),
    getPublicAuthSettings(),
    linkedAccounts(user.id),
    recentSecurityEvents(user.id, 10),
    hasPendingTempPassword(user.id),
  ]);
  return (
    <div className="max-w-2xl space-y-6">
      <PageHeader title="Security" description="Password, email address and connected sign-in methods." />
      {temp && <Alert tone="warning" title="Temporary password">You are using a temporary password. Please choose a new one.</Alert>}
      <Card>
        <CardHeader title={user.passwordHash ? "Change password" : "Set a password"} description="You will be signed out everywhere within about a minute after changing it." />
        <CardBody><PasswordForm hasPassword={!!user.passwordHash} minLength={settings.minPasswordLength} /></CardBody>
      </Card>
      <Card>
        <CardHeader title="Email address" description="We send a code to the new address to confirm it." />
        <CardBody><EmailChangeForm email={user.email} hasPassword={!!user.passwordHash} /></CardBody>
      </Card>
      <Card>
        <CardHeader title="Connected accounts" />
        <CardBody><ConnectedAccounts accounts={accounts} googleEnabled={pub.googleEnabled} callbackUrl="/account/security" /></CardBody>
      </Card>
      <Card>
        <CardHeader title="Recent activity" />
        <CardBody><SecurityEvents events={events} /></CardBody>
      </Card>
    </div>
  );
}

export default function SecurityPage() {
  return (
    <Suspense fallback={<p className="text-sm text-muted">Loading...</p>}>
      <Security />
    </Suspense>
  );
}
