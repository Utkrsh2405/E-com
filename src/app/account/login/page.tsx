import { Suspense } from "react";
import { CustomerShell } from "@/app/login/_components/customer-shell";
import { LoginView } from "@/app/login/_components/login-view";

export const metadata = { title: "Sign in", robots: { index: false } };

export default function CustomerLoginPage({ searchParams }: { searchParams: Promise<{ error?: string; next?: string }> }) {
  return (
    <CustomerShell title="Welcome back" subtitle="Sign in to see your orders and details.">
      <Suspense fallback={<div className="h-64 animate-pulse rounded-lg bg-surface-muted" aria-hidden="true" />}>
        <LoginView portal="customer" searchParams={searchParams} />
      </Suspense>
    </CustomerShell>
  );
}
