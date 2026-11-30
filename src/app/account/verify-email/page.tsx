import { Suspense } from "react";
import { CustomerShell } from "@/app/login/_components/customer-shell";
import { getPendingEmail } from "@/lib/auth/pending";
import { VerifyForm } from "./verify-form";

export const metadata = { title: "Verify email", robots: { index: false } };

async function VerifyView() {
  const pending = await getPendingEmail();
  return <VerifyForm pendingEmail={pending ?? undefined} />;
}

export default function VerifyEmailPage() {
  return (
    <CustomerShell title="Verify your email" subtitle="Confirm your address with a one-time code.">
      <Suspense fallback={<div className="h-48 animate-pulse rounded-lg bg-surface-muted" aria-hidden="true" />}>
        <VerifyView />
      </Suspense>
    </CustomerShell>
  );
}
