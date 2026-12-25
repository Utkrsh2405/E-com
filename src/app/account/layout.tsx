import { Suspense } from "react";
import { connection } from "next/server";
import { auth } from "@/auth";
import { AccountNav } from "@/components/account/AccountNav";
import { StorefrontThemeScript } from "@/components/theme/StorefrontThemeScript";
import { WebVitals } from "@/components/analytics/WebVitals";
import { signOutCustomer } from "@/components/account/actions";
import { SiteFooter } from "@/components/nav/SiteFooter";
import { SiteHeader } from "@/components/nav/SiteHeader";

// NOTE: this layout deliberately does NOT redirect. It also wraps the public auth pages
// (/account/login, /signup, /forgot-password, ...). Each protected page enforces auth itself
// via requireAccountUser() (src/lib/users/session.ts); layouts must never be the only gate.
async function AccountShell({ children }: { children: React.ReactNode }) {
  await connection();
  const session = await auth();
  if (!session?.user?.id) {
    return <div className="mx-auto w-full max-w-md px-4 py-10">{children}</div>;
  }
  return (
    <div className="mx-auto grid w-full max-w-6xl gap-6 px-4 py-6 sm:px-6 grid-cols-[minmax(0,1fr)] md:grid-cols-[200px_minmax(0,1fr)] md:gap-10 md:py-10">
      <aside className="min-w-0">
        <AccountNav
          signOut={
            <form action={signOutCustomer}>
              <button type="submit" className="w-full whitespace-nowrap rounded-lg px-3 py-2 text-left text-sm font-medium text-muted transition-colors hover:bg-surface-muted hover:text-text">
                Sign out
              </button>
            </form>
          }
        />
      </aside>
      <div className="min-w-0">{children}</div>
    </div>
  );
}

export default function AccountLayout({ children }: { children: React.ReactNode }) {
  return (
    <>
      <StorefrontThemeScript />
      <WebVitals />
      <Suspense fallback={<div className="h-14 border-b border-border" />}>
        <SiteHeader />
      </Suspense>
      <main className="flex-1 text-text">
        <Suspense fallback={<p className="p-8 text-sm text-muted">Loading...</p>}>
          <AccountShell>{children}</AccountShell>
        </Suspense>
      </main>
      <Suspense fallback={null}>
        <SiteFooter />
      </Suspense>
    </>
  );
}
