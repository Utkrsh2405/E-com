import Link from "next/link";
import type { ReactNode } from "react";
import { StorefrontThemeScript } from "@/components/theme/StorefrontThemeScript";

/** Centered card layout for the customer-facing auth pages. Follows the storefront light/dark choice. */
export function CustomerShell({ title, subtitle, children }: { title: string; subtitle?: string; children: ReactNode }) {
  return (
    <>
      <StorefrontThemeScript />
      <main className="app-scope flex min-h-screen flex-col items-center justify-center px-4 py-12">
        <div className="w-full max-w-[26rem]">
          <Link href="/" className="mb-5 inline-flex items-center gap-1.5 rounded text-sm font-medium text-muted hover:text-text">
            <span aria-hidden="true">&larr;</span> Back to store
          </Link>
          <div className="rounded-2xl border border-border bg-surface p-6 shadow-float sm:p-8">
            <h1 className="text-[26px] font-semibold leading-tight text-text">{title}</h1>
            {subtitle ? <p className="mb-7 mt-1.5 text-sm text-muted">{subtitle}</p> : <div className="mb-7" />}
            {children}
          </div>
        </div>
      </main>
    </>
  );
}
