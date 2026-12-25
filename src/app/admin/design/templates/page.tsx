import type { Metadata } from "next";
import { PageHeader } from "@/components/ui";
import { db } from "@/lib/db";
import { requirePermission } from "@/lib/guard";
import { DRAFT_MARKER } from "@/lib/pages/schema";
import { getSetting } from "@/lib/settings/store";
import { TEMPLATES, TEMPLATE_PAGES, getTemplate, type TemplatePage } from "@/lib/templates";
import { BACKUPS_KEY, parseBackups } from "@/lib/templates/apply";
import { TemplateGallery } from "./TemplateGallery";

export const metadata: Metadata = { title: "Templates" };

export default async function TemplatesPage() {
  await requirePermission("pages:write");
  const [[last], rows] = await Promise.all([
    getSetting(BACKUPS_KEY, parseBackups, []),
    db.pageLayout.findMany({ where: { templateId: { not: DRAFT_MARKER }, OR: [{ type: "HOME" }, { type: "CUSTOM_PAGE", slug: { in: TEMPLATE_PAGES.filter((p) => p !== "home") } }] }, select: { slug: true, jsonBlocks: true } }),
  ]);
  const existing = rows.filter((r) => Array.isArray(r.jsonBlocks) && r.jsonBlocks.length > 0).map((r) => (r.slug ?? "home") as TemplatePage);
  return (
    <div>
      <PageHeader title="Templates" description="Twenty complete shop designs. Each comes with a home, about, contact, FAQ and shipping page, and you can change every word and picture afterwards." />
      <TemplateGallery
        templates={TEMPLATES.map((t) => ({ id: t.id, name: t.name, sells: t.sells, group: t.group, summary: t.summary, colors: [t.theme.colors.primary, t.theme.colors.secondary, t.theme.colors.accent, t.theme.colors.muted] }))}
        existing={existing}
        last={last ? { id: last.id, template: last.template, name: getTemplate(last.template)?.name ?? "template" } : null}
      />
    </div>
  );
}
