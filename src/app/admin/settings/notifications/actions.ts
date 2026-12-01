"use server";

import { z } from "zod";
import { audit, requirePermission } from "@/lib/guard";
import { sendMail } from "@/lib/mail";
import { limitBy } from "@/lib/rate-limit";
import { setSetting } from "@/lib/settings/store";
import { EMAIL_TEMPLATES_KEY, getTemplates } from "@/lib/notifications";
import { DEFAULT_TEMPLATES, SAMPLE_VARS, TEMPLATE_NAMES, renderDef, validateTemplate } from "@/lib/notifications/render";

export type Result = { ok: true; message?: string } | { ok: false; error: string };

const saveSchema = z.object({
  name: z.enum(TEMPLATE_NAMES),
  enabled: z.boolean(),
  subject: z.string().max(200),
  body: z.string().max(8000),
});

export async function saveTemplate(input: unknown): Promise<Result> {
  const user = await requirePermission("settings:manage");
  const p = saveSchema.safeParse(input);
  if (!p.success) return { ok: false, error: "Invalid template" };
  const errs = validateTemplate(p.data.name, p.data);
  if (errs.length) return { ok: false, error: errs.join(" ") };
  const all = await getTemplates();
  all[p.data.name] = { enabled: p.data.enabled, subject: p.data.subject, body: p.data.body };
  await setSetting(EMAIL_TEMPLATES_KEY, all);
  await audit(user.id, "settings.email-template.update", { type: "StoreSetting", id: EMAIL_TEMPLATES_KEY }, { template: p.data.name, enabled: p.data.enabled });
  return { ok: true, message: "Template saved." };
}

export async function resetTemplate(input: unknown): Promise<Result> {
  const user = await requirePermission("settings:manage");
  const n = z.enum(TEMPLATE_NAMES).safeParse(input);
  if (!n.success) return { ok: false, error: "Unknown template" };
  const all = await getTemplates();
  all[n.data] = DEFAULT_TEMPLATES[n.data];
  await setSetting(EMAIL_TEMPLATES_KEY, all);
  await audit(user.id, "settings.email-template.reset", { type: "StoreSetting", id: EMAIL_TEMPLATES_KEY }, { template: n.data });
  return { ok: true, message: "Reset to default." };
}

/** Sends the (saved or draft) template with SAMPLE data to the signed-in staff member only. */
export async function sendTestEmail(input: unknown): Promise<Result> {
  const user = await requirePermission("settings:manage");
  const p = saveSchema.safeParse(input);
  if (!p.success) return { ok: false, error: "Invalid template" };
  if (!user.email) return { ok: false, error: "Your account has no email address." };
  const errs = validateTemplate(p.data.name, p.data);
  if (errs.length) return { ok: false, error: errs.join(" ") };
  if (!(await limitBy("notif-test", user.id, 5, 600))) return { ok: false, error: "Too many test emails. Try again in a few minutes." };
  const r = renderDef(p.data.name, p.data, SAMPLE_VARS);
  const res = await sendMail({ to: user.email, subject: `[Test] ${r.subject}`, text: r.text, html: r.html });
  if (!res.ok) return { ok: false, error: res.error === "mail_not_configured" ? "No email provider is configured (Settings > Email)." : "Could not send the test email." };
  return { ok: true, message: `Test sent to ${user.email}.` };
}
