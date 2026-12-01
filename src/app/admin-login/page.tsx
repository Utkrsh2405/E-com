import { Suspense } from "react";
import Link from "next/link";
import { LoginView } from "@/app/login/_components/login-view";
import { StaffShell } from "@/app/login/_components/auth-brand";

export const metadata = { title: "Staff sign in", robots: { index: false, follow: false } };

export default function AdminLoginPage({ searchParams }: { searchParams: Promise<{ error?: string; next?: string }> }) {
  return (
    <StaffShell>
      <h1 className="text-2xl font-semibold tracking-tight text-text">Staff sign in</h1>
      <p className="mb-8 mt-1 text-sm text-muted">Use your staff account to open the admin area.</p>
      <Suspense fallback={<div className="h-64 animate-pulse rounded-lg bg-surface-muted" aria-hidden="true" />}>
        <LoginView portal="staff" searchParams={searchParams} />
      </Suspense>
      <div className="mt-8 flex items-center justify-between text-sm text-muted">
        <Link href="/" className="hover:text-text">&larr; Back to store</Link>
        <span>
          Customer?{" "}
          <Link href="/login" className="font-medium text-accent hover:underline">Sign in here</Link>
        </span>
      </div>
    </StaffShell>
  );
}
