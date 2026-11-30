import { Suspense } from "react";
import { Icon } from "@/components/admin/icons";
import { LoginView } from "./_components/login-view";

export const metadata = { title: "Sign in", robots: { index: false } };

export default function LoginPage({ searchParams }: { searchParams: Promise<{ error?: string; next?: string }> }) {
  return (
    <main className="app-scope grid min-h-screen lg:grid-cols-2">
      <section className="relative hidden flex-col justify-between bg-accent p-12 text-accent-foreground lg:flex">
        <div className="flex items-center gap-2.5 text-lg font-semibold">
          <span className="flex h-9 w-9 items-center justify-center rounded-lg bg-accent-foreground/15">
            <Icon name="store" className="h-5 w-5" />
          </span>
          Store Admin
        </div>
        <div className="max-w-md">
          <h2 className="text-3xl font-semibold tracking-tight">Run your store with confidence.</h2>
          <p className="mt-3 text-base opacity-85">Products, orders, content and reports in one calm, fast workspace.</p>
        </div>
        <p className="text-sm opacity-70">Staff access only</p>
      </section>
      <section className="flex items-center justify-center px-4 py-12 sm:px-8">
        <div className="w-full max-w-sm">
          <div className="mb-8 flex items-center gap-2.5 lg:hidden">
            <span className="flex h-9 w-9 items-center justify-center rounded-lg bg-accent text-accent-foreground">
              <Icon name="store" className="h-5 w-5" />
            </span>
            <span className="text-lg font-semibold text-text">Store Admin</span>
          </div>
          <h1 className="text-2xl font-semibold tracking-tight text-text">Admin sign in</h1>
          <p className="mb-8 mt-1 text-sm text-muted">Use your staff account to continue.</p>
          <Suspense fallback={<div className="h-64 animate-pulse rounded-lg bg-surface-muted" aria-hidden="true" />}>
            <LoginView portal="staff" searchParams={searchParams} />
          </Suspense>
        </div>
      </section>
    </main>
  );
}
