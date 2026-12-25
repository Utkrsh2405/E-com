"use client";

import type { ReactNode } from "react";
import { Icon } from "./icons";
import { CommandPalette, CommandPaletteButton } from "./CommandPalette";
import { ThemeToggleButtonControl } from "./ThemeSwitchClient";
import { AdminShortcuts } from "./shortcuts/AdminShortcuts";

export function Topbar({ onMenu, menuOpen, children }: { onMenu: () => void; menuOpen: boolean; children?: ReactNode }) {
  return (
    <header className="sticky top-0 z-30 flex h-14 items-center gap-3 border-b border-border bg-surface/90 px-4 backdrop-blur sm:px-6 lg:px-8">
      <button
        type="button"
        onClick={onMenu}
        aria-label="Open menu"
        aria-expanded={menuOpen}
        aria-controls="admin-sidebar"
        className="flex h-9 w-9 items-center justify-center rounded-lg text-text hover:bg-surface-muted lg:hidden"
      >
        <Icon name="menu" className="h-5 w-5" />
      </button>
      <CommandPaletteButton className="w-full max-w-md" />
      <div className="ml-auto flex items-center gap-2">
        <ThemeToggleButtonControl />
        {children}
      </div>
      <CommandPalette />
      <AdminShortcuts />
    </header>
  );
}
