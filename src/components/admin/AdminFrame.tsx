"use client";

import { useCallback, useState, type ReactNode } from "react";
import type { NavGroup } from "./nav";
import { Sidebar } from "./Sidebar";
import { Topbar } from "./Topbar";

// Rail layout is pure CSS keyed off <html data-sb="c"> (desktop only), so the mobile drawer is untouched.
const RAIL_CSS = `
@media (min-width:1024px){
  .admin-aside{transition:width .2s ease}
  .admin-wrap{padding-left:16rem;transition:padding-left .2s ease}
  html[data-sb="c"] .admin-aside{width:4rem}
  html[data-sb="c"] .admin-wrap{padding-left:4rem}
  html[data-sb="c"] .admin-aside .sb-label,
  html[data-sb="c"] .admin-aside .sb-group-btn{display:none}
  html[data-sb="c"] .admin-aside .sb-divider{display:block}
  html[data-sb="c"] .admin-aside .sb-items[hidden]{display:block}
  html[data-sb="c"] .admin-aside a{justify-content:center;padding-left:0;padding-right:0}
  html[data-sb="c"] .admin-aside .sb-head{flex-direction:column;justify-content:center;gap:.25rem;height:auto;padding:.5rem 0}
}
@media (prefers-reduced-motion:reduce){.admin-aside,.admin-wrap{transition:none!important}}
`;

/** Client shell: owns the mobile drawer state. `userMenu` is a server-rendered slot. */
export function AdminFrame({ groups, userMenu, children }: { groups: NavGroup[]; userMenu: ReactNode; children: ReactNode }) {
  const [open, setOpen] = useState(false);
  const close = useCallback(() => setOpen(false), []);
  return (
    <div className="app-scope min-h-screen">
      <style>{RAIL_CSS}</style>
      <a
        href="#admin-main"
        className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-[60] focus:rounded-lg focus:bg-surface focus:px-3 focus:py-2 focus:text-sm focus:text-text"
      >
        Skip to content
      </a>
      <Sidebar groups={groups} open={open} onClose={close} />
      <div className="admin-wrap">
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
