import Link from "next/link";
import type { ReactNode } from "react";

/** Centered card layout for the customer-facing auth pages. */
export function CustomerShell({ title, subtitle, children }: { title: string; subtitle?: string; children: ReactNode }) {
  return (
    <main className="app-scope flex min-h-screen flex-col items-center justify-center px-4 py-12">
      <div className="w-full max-w-md">
        <Link href="/" className="mb-6 inline-block text-sm text-muted hover:text-text">
          &larr; Back to store
        </Link>
        <div className="rounded-xl border border-border bg-surface p-6 shadow-sm sm:p-8">
          <h1 className="text-2xl font-semibold tracking-tight text-text">{title}</h1>
          {subtitle && <p className="mb-6 mt-1 text-sm text-muted">{subtitle}</p>}
          {!subtitle && <div className="mb-6" />}
          {children}
        </div>
      </div>
    </main>
  );
}
