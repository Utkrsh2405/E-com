"use client";

import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from "react";
import type { NavGroup } from "./nav";
import { Sidebar } from "./Sidebar";
import { Topbar } from "./Topbar";

/**
 * Lets a full-screen descendant (e.g. the page editor) hide the admin shell's
 * Sidebar/Topbar landmarks from the tab order and accessibility tree while it
 * covers them visually with a `fixed inset-0` overlay.
 */
const AdminChromeContext = createContext<(hidden: boolean) => void>(() => {});

/** Call with `true` while a full-screen overlay is mounted, and `false` (or clean up) when it unmounts. */
export function useSetAdminChromeHidden(hidden: boolean) {
  const setHidden = useContext(AdminChromeContext);
  useEffect(() => {
    if (!hidden) return;
    setHidden(true);
    return () => setHidden(false);
  }, [hidden, setHidden]);
}

// Rail layout is pure CSS keyed off <html data-sb="c"> (desktop only), so the mobile drawer is untouched.
const RAIL_CSS = `
.admin-aside .sb-icon{display:none}
@media (min-width:1024px){
  .admin-aside{transition:width .2s ease}
  .admin-wrap{padding-left:16rem;transition:padding-left .2s ease}
  html[data-sb="c"] .admin-aside{width:4rem}
  html[data-sb="c"] .admin-wrap{padding-left:4rem}
  html[data-sb="c"] .admin-aside .sb-label,
  html[data-sb="c"] .admin-aside .sb-group-btn{display:none}
  html[data-sb="c"] .admin-aside .sb-divider{display:block}
  html[data-sb="c"] .admin-aside .sb-icon{display:block}
  html[data-sb="c"] .admin-aside .sb-items{margin:0;padding:0;border:0}
  html[data-sb="c"] .admin-aside .sb-items[hidden]{display:block}
  html[data-sb="c"] .admin-aside a{justify-content:center;padding-left:0;padding-right:0}
  html[data-sb="c"] .admin-aside .sb-head{flex-direction:column;justify-content:center;gap:.25rem;height:auto;padding:.5rem 0}
}
@media (prefers-reduced-motion:reduce){.admin-aside,.admin-wrap{transition:none!important}}
`;

/** Client shell: owns the mobile drawer state. `userMenu` is a server-rendered slot. */
export function AdminFrame({ groups, userMenu, children }: { groups: NavGroup[]; userMenu: ReactNode; children: ReactNode }) {
  const [open, setOpen] = useState(false);
  const [chromeHidden, setChromeHidden] = useState(false);
  const close = useCallback(() => setOpen(false), []);
  return (
    <AdminChromeContext.Provider value={setChromeHidden}>
      <div className="app-scope min-h-screen">
        <style>{RAIL_CSS}</style>
        <a
          href="#admin-main"
          className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-[60] focus:rounded-lg focus:bg-surface focus:px-3 focus:py-2 focus:text-sm focus:text-text"
        >
          Skip to content
        </a>
        <div inert={chromeHidden || undefined} aria-hidden={chromeHidden || undefined}>
          <Sidebar groups={groups} open={open} onClose={close} />
        </div>
        <div className="admin-wrap">
          <div inert={chromeHidden || undefined} aria-hidden={chromeHidden || undefined}>
            <Topbar onMenu={() => setOpen(true)} menuOpen={open}>
              {userMenu}
            </Topbar>
          </div>
          <main id="admin-main" className="mx-auto w-full max-w-7xl px-4 py-7 sm:px-6 lg:px-8">
            {children}
          </main>
        </div>
      </div>
    </AdminChromeContext.Provider>
  );
}
