"use client";

import dynamic from "next/dynamic";

/**
 * Lazily loaded editor parts. Each is only needed after a user action (opening
 * a drawer/dialog) or only in Advanced mode, so it stays out of the first-load
 * bundle. `preload*` helpers can be called on hover/focus of the trigger.
 */
function PanelSkeleton({ className = "h-full min-h-40" }: { className?: string }) {
  return <div aria-hidden className={`animate-pulse rounded-md bg-surface ${className}`} />;
}
const Nothing = () => null;

const loadInspector = () => import("@/components/admin/page-editor/Inspector").then((m) => m.Inspector);
const loadLayers = () => import("@/components/admin/page-editor/LayersPanel").then((m) => m.LayersPanel);
const loadBlockPicker = () => import("@/components/admin/page-editor/BlockPicker").then((m) => m.BlockPicker);
const loadAddPanel = () => import("@/components/admin/page-editor/BlockPicker").then((m) => m.AddPanel);
const loadGallery = () => import("@/components/admin/page-editor/simple/AddSectionGallery").then((m) => m.AddSectionGallery);
const loadDesigner = () => import("@/components/admin/page-editor/designer/SectionDesigner").then((m) => m.SectionDesigner);
const loadTheme = () => import("@/components/admin/page-editor/ThemePanel").then((m) => m.ThemePanel);
const loadSettings = () => import("@/components/admin/page-editor/PageSettingsPanel").then((m) => m.PageSettingsPanel);
const loadPresets = () => import("@/components/admin/page-editor/simple/PresetsPanel").then((m) => m.PresetsPanel);
const loadHistory = () => import("@/components/admin/page-editor/simple/HistoryDrawer").then((m) => m.HistoryDrawer);
const loadHelp = () => import("@/components/admin/page-editor/simple/HelpDrawer").then((m) => m.HelpDrawer);
const loadTour = () => import("@/components/admin/page-editor/simple/Tour").then((m) => m.Tour);
const loadStarter = () => import("@/components/admin/page-editor/simple/StarterChooser").then((m) => m.StarterChooser);
const loadPublish = () => import("@/components/admin/page-editor/simple/PublishPanel").then((m) => m.PublishPanel);
const loadConfirm = () => import("@/components/admin/page-editor/simple/PublishPanel").then((m) => m.ConfirmDialog);

export const Inspector = dynamic(loadInspector, { loading: () => <PanelSkeleton /> });
export const LayersPanel = dynamic(loadLayers, { loading: () => <PanelSkeleton /> });
export const BlockPicker = dynamic(loadBlockPicker, { loading: Nothing });
export const AddPanel = dynamic(loadAddPanel, { loading: () => <PanelSkeleton /> });
export const AddSectionGallery = dynamic(loadGallery, { loading: Nothing });
export const SectionDesigner = dynamic(loadDesigner, { loading: Nothing });
export const ThemePanel = dynamic(loadTheme, { loading: Nothing });
export const PageSettingsPanel = dynamic(loadSettings, { loading: Nothing });
export const PresetsPanel = dynamic(loadPresets, { loading: () => <PanelSkeleton /> });
export const HistoryDrawer = dynamic(loadHistory, { loading: Nothing });
export const HelpDrawer = dynamic(loadHelp, { loading: Nothing });
export const Tour = dynamic(loadTour, { loading: Nothing });
export const StarterChooser = dynamic(loadStarter, { loading: Nothing });
export const PublishPanel = dynamic(loadPublish, { loading: Nothing });
export const ConfirmDialog = dynamic(loadConfirm, { loading: Nothing });

/** Prefetch helpers for hover/focus on trigger buttons. */
export const preload = {
  inspector: () => void loadInspector(),
  addPanel: () => void loadAddPanel(),
  picker: () => {
    void loadBlockPicker();
    void loadGallery();
    void loadDesigner();
  },
  theme: () => void loadTheme(),
  settings: () => void loadSettings(),
  presets: () => void loadPresets(),
  history: () => void loadHistory(),
  help: () => {
    void loadHelp();
    void loadTour();
  },
  starter: () => void loadStarter(),
  publish: () => void loadPublish(),
};
