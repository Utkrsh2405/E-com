import { Suspense } from "react";
import Link from "next/link";
import { redirect } from "next/navigation";
import { auth } from "@/auth";
import { Alert } from "@/components/ui";
import { CustomerShell } from "@/app/login/_components/customer-shell";
import { SocialButtons } from "@/app/login/_components/social-buttons";
import { getPublicAuthSettings } from "@/lib/auth/settings";
import { safeNextPath } from "@/lib/auth/redirect";
import { SignupForm } from "./signup-form";

export const metadata = { title: "Create account", robots: { index: false } };

async function SignupView({ searchParams }: { searchParams: Promise<{ next?: string }> }) {
  const sp = await searchParams;
  if ((await auth())?.user) redirect("/account");
  const s = await getPublicAuthSettings();
  if (!s.allowCustomerSignup) {
    return (
      <Alert tone="info" title="Sign-ups are closed">
        We are not accepting new accounts right now. Already registered?{" "}
        <Link href="/login" className="font-medium underline">
          Sign in
        </Link>
      </Alert>
    );
  }
  const next = sp.next ? safeNextPath(sp.next, "") || undefined : undefined;
  return (
    <>
      <SignupForm minPasswordLength={s.minPasswordLength} next={next} />
      <SocialButtons google={s.googleEnabled && s.customerMethods.google} meta={s.metaEnabled && s.customerMethods.meta} portal="customer" next={next} divider="or sign up with" />
    </>
  );
}

export default function SignupPage({ searchParams }: { searchParams: Promise<{ next?: string }> }) {
  return (
    <CustomerShell title="Create your account" subtitle="Track orders and check out faster.">
      <Suspense fallback={<div className="h-72 animate-pulse rounded-lg bg-surface-muted" aria-hidden="true" />}>
        <SignupView searchParams={searchParams} />
      </Suspense>
    </CustomerShell>
  );
}
