import { Suspense } from "react";
import { AvatarUploader } from "@/components/account/AvatarUploader";
import { ProfileForm } from "@/components/account/ProfileForm";
import { Card, CardBody, CardHeader, PageHeader } from "@/components/ui";
import { getCustomerForUser } from "@/lib/users/data";
import { requireAccountUser } from "@/lib/users/session";

async function Profile() {
  const user = await requireAccountUser();
  const customer = await getCustomerForUser(user);
  return (
    <div className="max-w-2xl space-y-6">
      <PageHeader title="Profile" description="Your name, photo and contact number." />
      <Card>
        <CardHeader title="Photo" />
        <CardBody><AvatarUploader name={user.name} email={user.email} image={user.image} /></CardBody>
      </Card>
      <Card>
        <CardHeader title="Details" />
        <CardBody><ProfileForm name={user.name ?? ""} email={user.email} phone={customer?.phone} withPhone /></CardBody>
      </Card>
    </div>
  );
}

export default function ProfilePage() {
  return (
    <Suspense fallback={<p className="text-sm text-muted">Loading...</p>}>
      <Profile />
    </Suspense>
  );
}
