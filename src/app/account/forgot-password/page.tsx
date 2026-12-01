import { Suspense } from "react";
import { CustomerShell } from "@/app/login/_components/customer-shell";
import { getPublicAuthSettings } from "@/lib/auth/settings";
import { parsePortal } from "@/lib/auth/portal";
import { ForgotForm } from "./forgot-form";

export const metadata = { title: "Reset password", robots: { index: false, follow: false } };

async function ForgotView({ searchParams }: { searchParams: Promise<{ portal?: string | string[] }> }) {
  const [s, sp] = await Promise.all([getPublicAuthSettings(), searchParams]);
  const portal = parsePortal(Array.isArray(sp.portal) ? sp.portal[0] : sp.portal);
  return <ForgotForm minPasswordLength={s.minPasswordLength} portal={portal} />;
}

export default function ForgotPasswordPage({ searchParams }: { searchParams: Promise<{ portal?: string | string[] }> }) {
  return (
    <CustomerShell title="Reset your password" subtitle="Get a one-time code by email, then choose a new password.">
      <Suspense fallback={<div className="h-48 animate-pulse rounded-lg bg-surface-muted" aria-hidden="true" />}>
        <ForgotView searchParams={searchParams} />
      </Suspense>
    </CustomerShell>
  );
}
