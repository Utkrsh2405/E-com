import { Suspense } from "react";
import { Alert, Card, CardBody, CardHeader, PageHeader } from "@/components/ui";
import { ThemeSwitch } from "@/components/admin/ThemeSwitch";
import { AvatarUploader } from "@/components/account/AvatarUploader";
import { ConnectedAccounts } from "@/components/account/ConnectedAccounts";
import { EmailChangeForm } from "@/components/account/EmailChangeForm";
import { PasswordForm } from "@/components/account/PasswordForm";
import { ProfileForm } from "@/components/account/ProfileForm";
import { SecurityEvents } from "@/components/account/SecurityEvents";
import { getAuthSettings, getPublicAuthSettings } from "@/lib/auth/settings";
import { hasPendingTempPassword, linkedAccounts, recentSecurityEvents } from "@/lib/users/data";
import { requireStaffUser } from "@/lib/users/session";

async function Profile() {
  const user = await requireStaffUser();
  const [settings, pub, accounts, events, temp] = await Promise.all([
    getAuthSettings(),
    getPublicAuthSettings(),
    linkedAccounts(user.id),
    recentSecurityEvents(user.id, 10),
    hasPendingTempPassword(user.id),
  ]);
  return (
    <div className="max-w-3xl space-y-6">
      <PageHeader title="My profile" description={`Signed in as ${user.email} (${user.roles.join(", ")})`} />
      {temp && (
        <Alert tone="warning" title="Temporary password">
          An administrator issued you a temporary password. Choose a new one below.
        </Alert>
      )}
      <Card>
        <CardHeader title="Appearance" description="Choose light, dark or follow your system." />
        <CardBody>
          <ThemeSwitch />
        </CardBody>
      </Card>
      <Card>
        <CardHeader title="Photo" />
        <CardBody>
          <AvatarUploader name={user.name} email={user.email} image={user.image} />
        </CardBody>
      </Card>
      <Card>
        <CardHeader title="Details" />
        <CardBody>
          <ProfileForm name={user.name ?? ""} email={user.email} />
        </CardBody>
      </Card>
      <Card>
        <CardHeader title="Password" description="Changing it signs you out everywhere within about a minute." />
        <CardBody>
          <PasswordForm hasPassword={!!user.passwordHash} minLength={settings.minPasswordLength} />
        </CardBody>
      </Card>
      <Card>
        <CardHeader title="Email address" description="We send a code to the new address to confirm it." />
        <CardBody>
          <EmailChangeForm email={user.email} hasPassword={!!user.passwordHash} />
        </CardBody>
      </Card>
      <Card>
        <CardHeader title="Connected accounts" />
        <CardBody>
          <ConnectedAccounts accounts={accounts} googleEnabled={pub.googleEnabled} callbackUrl="/admin/profile" />
        </CardBody>
      </Card>
      <Card>
        <CardHeader title="Recent security events" description="The last 10 sign-in and account events." />
        <CardBody>
          <SecurityEvents events={events} />
        </CardBody>
      </Card>
    </div>
  );
}

export default function ProfilePage() {
  return (
    <Suspense fallback={<p className="text-sm text-muted">Loading profile...</p>}>
      <Profile />
    </Suspense>
  );
}
