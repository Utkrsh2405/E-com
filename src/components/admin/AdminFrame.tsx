"use client";

import { useCallback, useState, type ReactNode } from "react";
import type { NavGroup } from "./nav";
import { Sidebar } from "./Sidebar";
import { Topbar } from "./Topbar";

/** Client shell: owns the mobile drawer state. `userMenu` is a server-rendered slot. */
export function AdminFrame({ groups, userMenu, children }: { groups: NavGroup[]; userMenu: ReactNode; children: ReactNode }) {
  const [open, setOpen] = useState(false);
  const close = useCallback(() => setOpen(false), []);
  return (
    <div className="app-scope min-h-screen">
      <a
        href="#admin-main"
        className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-[60] focus:rounded-lg focus:bg-surface focus:px-3 focus:py-2 focus:text-sm focus:text-text"
      >
        Skip to content
      </a>
      <Sidebar groups={groups} open={open} onClose={close} />
      <div className="lg:pl-64">
        <Topbar onMenu={() => setOpen(true)} menuOpen={open}>
          {userMenu}
        </Topbar>
        <main id="admin-main" className="mx-auto w-full max-w-6xl px-4 py-8 sm:px-6 lg:px-8">
          {children}
        </main>
      </div>
    </div>
  );
}
