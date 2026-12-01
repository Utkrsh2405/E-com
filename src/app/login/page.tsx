import { Suspense } from "react";
import { CustomerShell } from "./_components/customer-shell";
import { LoginView } from "./_components/login-view";

export const metadata = { title: "Sign in", robots: { index: false, follow: false } };

/** Customer sign-in. Staff can also sign in here and are routed to /admin; their dedicated page is /admin-login. */
export default function LoginPage({ searchParams }: { searchParams: Promise<{ error?: string; next?: string }> }) {
  return (
    <CustomerShell title="Welcome back" subtitle="Sign in to see your orders and details.">
      <Suspense fallback={<div className="h-64 animate-pulse rounded-lg bg-surface-muted" aria-hidden="true" />}>
        <LoginView portal="customer" searchParams={searchParams} />
      </Suspense>
    </CustomerShell>
  );
}
