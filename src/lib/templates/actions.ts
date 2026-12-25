"use server";

import { randomUUID } from "node:crypto";
import { revalidatePath, updateTag } from "next/cache";
import { Prisma } from "@/generated/prisma/client";
import { db } from "@/lib/db";
import { ForbiddenError, audit, requirePermission } from "@/lib/guard";
import { navItemsSchema } from "@/lib/navigation/schema";
import { recordRevision } from "@/lib/pages/revisions";
import { DRAFT_MARKER, draftSlugFor, parseStoredBlocks, validateBlocks } from "@/lib/pages/schema";
import { THEME_SLUG } from "@/lib/pages/theme-shared";
import { settingTag } from "@/lib/settings/store";
import { parseEnvelope, publishDraft } from "@/lib/site/envelope";
import { DEFAULT_FOOTER, FOOTER_KEY, footerConfigSchema, parseFooterConfig } from "@/lib/site/footer-schema";
import { DEFAULT_HEADER, HEADER_KEY, headerConfigSchema, parseHeaderConfig } from "@/lib/site/header-schema";
import { BACKUPS_KEY, MAX_BACKUPS, addMenuLinks, applySchema, footerWithTemplate, headerWithTemplate, pageSlug, parseBackups, removeMenuLinks, type TemplateBackup } from "./apply";
import { getTemplate } from "./index";

export type TemplateResult = { ok: true } | { ok: false; error: string };
type Tx = Prisma.TransactionClient;

// The home-page lock of lib/pages/actions.ts, so applying never races the creation of the home page (or another apply).
const LOCK = 726_001_001;
const json = (v: unknown) => v as Prisma.InputJsonValue;
const TX = { maxWait: 10_000, timeout: 30_000 };

const findPage = (tx: Tx, slug: string | null) =>
  tx.pageLayout.findFirst({ where: { type: slug === null ? "HOME" : "CUSTOM_PAGE", slug, templateId: { not: DRAFT_MARKER } }, orderBy: [{ updatedAt: "desc" }, { id: "asc" }] });
const readSetting = async (tx: Tx, key: string) => (await tx.storeSetting.findUnique({ where: { key } }))?.value ?? null;
const writeSetting = (tx: Tx, key: string, value: unknown) => tx.storeSetting.upsert({ where: { key }, update: { value: json(value) }, create: { key, value: json(value) } });
const restoreSetting = (tx: Tx, key: string, value: unknown) => (value === null || value === undefined ? tx.storeSetting.deleteMany({ where: { key } }) : writeSetting(tx, key, value));
const themeWhere = { type_slug: { type: "CUSTOM_PAGE" as const, slug: THEME_SLUG } };
const writeTheme = (tx: Tx, theme: unknown) =>
  tx.pageLayout.upsert({ where: themeWhere, create: { type: "CUSTOM_PAGE", slug: THEME_SLUG, templateId: "theme", jsonBlocks: json(theme), isPublished: false }, update: { jsonBlocks: json(theme) } });

/** The whole storefront changes, so every cached part of it is refreshed at once. */
function refresh(slugs: (string | null)[]) {
  for (const tag of ["pages", "theme", "navigation", settingTag(HEADER_KEY), settingTag(FOOTER_KEY), ...slugs.map((s) => `page:${s ?? "home"}`)]) updateTag(tag);
  revalidatePath("/", "layout");
}

async function run(work: () => Promise<TemplateResult>): Promise<TemplateResult> {
  try {
    return await work();
  } catch (e) {
    if (e instanceof ForbiddenError) return { ok: false, error: "You don't have permission to change the store's design." };
    console.error("template action failed", e);
    return { ok: false, error: "Something went wrong and nothing was changed. Please try again." };
  }
}

/** Publishes a template's pages and look in one step. What was there before is saved first, so it can be undone. */
export async function applyTemplate(input: unknown): Promise<TemplateResult> {
  return run(async () => {
    const user = await requirePermission("pages:write");
    const p = applySchema.safeParse(input);
    const t = p.success ? getTemplate(p.data.id) : undefined;
    if (!p.success || !t) return { ok: false, error: "That template doesn't exist." };
    const pages = [...new Set(p.data.pages)];
    if (!pages.length && !p.data.look) return { ok: false, error: "Choose at least one page, or the colors and fonts." };
    const built = pages.map((page) => ({ page, slug: pageSlug(page), check: validateBlocks(t.build(page)) }));
    const bad = built.find((b) => !b.check.ok);
    if (bad) return { ok: false, error: `The ${bad.page} page of this template is not valid.` };

    const saved = await db.$transaction(async (tx) => {
      await tx.$executeRaw(Prisma.sql`SELECT pg_advisory_xact_lock(${LOCK})`);
      const backup: TemplateBackup = { id: randomUUID(), at: new Date().toISOString(), by: user.name ?? null, template: t.id, pages: [], look: null, menus: [] };
      const revisions: { id: string; blocks: unknown[] }[] = [];

      for (const { slug, check } of built) {
        if (!check.ok) continue;
        const type = slug === null ? ("HOME" as const) : ("CUSTOM_PAGE" as const);
        const live = await findPage(tx, slug);
        const draftWhere = live ? { type_slug: { type, slug: draftSlugFor(live.id) } } : null;
        const draft = draftWhere ? await tx.pageLayout.findUnique({ where: draftWhere }) : null;
        backup.pages.push({ slug, before: live ? { blocks: parseStoredBlocks(live.jsonBlocks), published: live.isPublished, draft: draft ? parseStoredBlocks(draft.jsonBlocks) : null } : null });
        const row = live
          ? await tx.pageLayout.update({ where: { id: live.id }, data: { jsonBlocks: json(check.blocks), isPublished: true } })
          : await tx.pageLayout.create({ data: { type, slug, templateId: "default", jsonBlocks: json(check.blocks), isPublished: true } });
        if (draftWhere) await tx.pageLayout.deleteMany({ where: { type, slug: draftWhere.type_slug.slug, templateId: DRAFT_MARKER } });
        revisions.push({ id: row.id, blocks: check.blocks });
      }

      if (p.data.look) {
        const [theme, header, footer] = [await tx.pageLayout.findUnique({ where: themeWhere }), await readSetting(tx, HEADER_KEY), await readSetting(tx, FOOTER_KEY)];
        backup.look = { theme: theme?.jsonBlocks ?? null, header, footer };
        const h = parseEnvelope(header, parseHeaderConfig);
        const f = parseEnvelope(footer, parseFooterConfig);
        await writeTheme(tx, t.theme);
        await writeSetting(tx, HEADER_KEY, publishDraft(h, headerConfigSchema.parse(headerWithTemplate(h.published ?? DEFAULT_HEADER, t))));
        await writeSetting(tx, FOOTER_KEY, publishDraft(f, footerConfigSchema.parse(footerWithTemplate(f.published ?? DEFAULT_FOOTER, t))));
      }

      for (const handle of ["header", "footer"] as const) {
        const row = await tx.navigationMenu.findUnique({ where: { handle } });
        const parsed = row ? navItemsSchema.safeParse(row.items) : null;
        const { items, added } = addMenuLinks(parsed?.success ? parsed.data : null, handle, pages);
        if (!added.length) continue;
        await tx.navigationMenu.upsert({ where: { handle }, create: { handle, items }, update: { items } });
        backup.menus.push({ handle, existed: !!row, added });
      }

      await writeSetting(tx, BACKUPS_KEY, { items: [backup, ...parseBackups(await readSetting(tx, BACKUPS_KEY))].slice(0, MAX_BACKUPS) });
      return { revisions, backupId: backup.id };
    }, TX);

    for (const r of saved.revisions) await recordRevision(r.id, r.blocks, { kind: "starter", label: `Template: ${t.name}`, user });
    await audit(user.id, "template.apply", { type: "StoreTemplate", id: t.id }, { pages, look: p.data.look, backup: saved.backupId });
    refresh(built.map((b) => b.slug));
    return { ok: true };
  });
}

/** Puts back what the last applied template replaced. Pages it created are unpublished, not deleted, so edits are never lost. */
export async function undoTemplate(backupId: string): Promise<TemplateResult> {
  return run(async () => {
    const user = await requirePermission("pages:write");
    const done = await db.$transaction(async (tx) => {
      await tx.$executeRaw(Prisma.sql`SELECT pg_advisory_xact_lock(${LOCK})`);
      const [last, ...older] = parseBackups(await readSetting(tx, BACKUPS_KEY));
      if (!last || last.id !== backupId) return null;
      const revisions: { id: string; blocks: unknown[] }[] = [];

      for (const { slug, before } of last.pages) {
        const type = slug === null ? ("HOME" as const) : ("CUSTOM_PAGE" as const);
        const live = await findPage(tx, slug);
        if (live) revisions.push({ id: live.id, blocks: parseStoredBlocks(live.jsonBlocks) });
        if (!before) {
          if (live) await tx.pageLayout.update({ where: { id: live.id }, data: { isPublished: false } });
          continue;
        }
        const data = { jsonBlocks: json(before.blocks), isPublished: before.published };
        const row = live ? await tx.pageLayout.update({ where: { id: live.id }, data }) : await tx.pageLayout.create({ data: { type, slug, templateId: "default", ...data } });
        const draftSlug = draftSlugFor(row.id);
        if (before.draft)
          await tx.pageLayout.upsert({
            where: { type_slug: { type, slug: draftSlug } },
            create: { type, slug: draftSlug, templateId: DRAFT_MARKER, jsonBlocks: json(before.draft), isPublished: false },
            update: { jsonBlocks: json(before.draft) },
          });
        else await tx.pageLayout.deleteMany({ where: { type, slug: draftSlug, templateId: DRAFT_MARKER } });
      }

      if (last.look) {
        if (last.look.theme === null || last.look.theme === undefined) await tx.pageLayout.deleteMany({ where: { type: "CUSTOM_PAGE", slug: THEME_SLUG } });
        else await writeTheme(tx, last.look.theme);
        await restoreSetting(tx, HEADER_KEY, last.look.header);
        await restoreSetting(tx, FOOTER_KEY, last.look.footer);
      }

      for (const m of last.menus) {
        const row = await tx.navigationMenu.findUnique({ where: { handle: m.handle } });
        const parsed = row ? navItemsSchema.safeParse(row.items) : null;
        if (!parsed?.success) continue;
        const items = removeMenuLinks(parsed.data, m.added);
        const untouched = !m.existed && JSON.stringify(parsed.data) === JSON.stringify(addMenuLinks(null, m.handle, ["about", "contact", "faq", "shipping-returns"].filter((s) => m.added.some((a) => a.href === `/pages/${s}`)) as never).items);
        if (untouched) await tx.navigationMenu.delete({ where: { handle: m.handle } });
        else await tx.navigationMenu.update({ where: { handle: m.handle }, data: { items } });
      }

      await writeSetting(tx, BACKUPS_KEY, { items: older });
      return { last, revisions };
    }, TX);

    if (!done) return { ok: false, error: "The design changed in the meantime. Reload the page and try again." };
    for (const r of done.revisions) await recordRevision(r.id, r.blocks, { kind: "before-restore", label: "Before going back to the previous design", user });
    await audit(user.id, "template.undo", { type: "StoreTemplate", id: done.last.template }, { backup: done.last.id });
    refresh(done.last.pages.map((x) => x.slug));
    return { ok: true };
  });
}
