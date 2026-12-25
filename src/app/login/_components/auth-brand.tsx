import type { ReactNode } from "react";
import { Icon } from "@/components/admin/icons";

/** Split-screen staff layout used by /admin-login. */
export function StaffShell({ children }: { children: ReactNode }) {
  return (
    <main className="app-scope grid grid-cols-1 min-h-screen lg:grid-cols-2">
      <section className="relative hidden flex-col justify-between bg-[#0b473b] p-12 text-white lg:flex">
        <div className="flex items-center gap-2.5 text-lg font-semibold">
          <span className="flex h-9 w-9 items-center justify-center rounded-lg bg-white/15">
            <Icon name="store" className="h-5 w-5" />
          </span>
          Store Admin
        </div>
        <div className="max-w-md">
          <h2 className="text-4xl font-semibold leading-tight">Orders, products and reports, all in one place.</h2>
          <p className="mt-4 text-base text-white/85">Sign in to pick up where you left off.</p>
        </div>
        <p className="text-sm text-white/75">Staff access only</p>
      </section>
      <section className="flex items-center justify-center px-4 py-12 sm:px-8">
        <div className="w-full max-w-sm">
          <div className="mb-8 flex items-center gap-2.5 lg:hidden">
            <span className="flex h-9 w-9 items-center justify-center rounded-lg bg-accent text-accent-foreground">
              <Icon name="store" className="h-5 w-5" />
            </span>
            <span className="text-lg font-semibold text-text">Store Admin</span>
          </div>
          {children}
        </div>
      </section>
    </main>
  );
}
