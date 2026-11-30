import { Suspense } from "react";
import { CustomerShell } from "@/app/login/_components/customer-shell";
import { getPublicAuthSettings } from "@/lib/auth/settings";
import { ForgotForm } from "./forgot-form";

export const metadata = { title: "Reset password", robots: { index: false } };

async function ForgotView() {
  const s = await getPublicAuthSettings();
  return <ForgotForm minPasswordLength={s.minPasswordLength} />;
}

export default function ForgotPasswordPage() {
  return (
    <CustomerShell title="Reset your password" subtitle="Get a one-time code by email, then choose a new password.">
      <Suspense fallback={<div className="h-48 animate-pulse rounded-lg bg-surface-muted" aria-hidden="true" />}>
        <ForgotView />
      </Suspense>
    </CustomerShell>
  );
}
