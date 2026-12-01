"use server";

import { randomUUID } from "node:crypto";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { audit, requirePermission } from "@/lib/guard";
import { validateWebhookUrl } from "./ssrf";
import { EVENT_NAMES } from "./types";
import {
  allowLocalTargets,
  deliver,
  encryptSecret,
  generateSecret,
  listWebhooks,
  updateWebhooks,
  type DeliveryResult,
} from "./webhooks";

export type WebhookFormState =
  | { ok?: boolean; error?: string; fieldErrors?: Record<string, string>; createdSecret?: string; createdId?: string }
  | undefined;

export type WebhookTestState = { ok?: boolean; message?: string } | undefined;

const input = z.object({
  id: z.string().min(1).max(64).optional(),
  url: z.string().trim().min(1).max(2048),
  events: z.array(z.enum(EVENT_NAMES)).min(1, "Pick at least one event"),
  isActive: z.boolean(),
});

export async function saveWebhook(_prev: WebhookFormState, formData: FormData): Promise<WebhookFormState> {
  const user = await requirePermission("integrations:manage");
  const parsed = input.safeParse({
    id: formData.get("id") || undefined,
    url: formData.get("url") ?? "",
    events: formData.getAll("events"),
    isActive: formData.get("isActive") === "on",
  });
  if (!parsed.success) {
    const fieldErrors: Record<string, string> = {};
    for (const i of parsed.error.issues) fieldErrors[String(i.path[0] ?? "form")] ??= i.message;
    return { error: "Please fix the highlighted fields", fieldErrors };
  }
  const d = parsed.data;
  const check = validateWebhookUrl(d.url, { allowLocal: allowLocalTargets() });
  if (!check.ok) return { error: "Invalid URL", fieldErrors: { url: check.error } };

  const id = d.id ?? randomUUID();
  const secret = d.id ? null : generateSecret();
  const secretEncrypted = secret ? encryptSecret(secret) : "";
  const outcome = await updateWebhooks((list) => {
    const next = [...list];
    if (d.id) {
      const idx = next.findIndex((h) => h.id === d.id);
      if (idx < 0) return { list: null, result: "notfound" as const };
      next[idx] = { ...next[idx], url: check.url.toString(), events: d.events, isActive: d.isActive };
      return { list: next, result: "ok" as const };
    }
    if (next.length >= 20) return { list: null, result: "max" as const };
    next.push({ id, url: check.url.toString(), events: d.events, secretEncrypted, isActive: d.isActive });
    return { list: next, result: "ok" as const };
  });
  if (outcome === "notfound") return { error: "Webhook not found" };
  if (outcome === "max") return { error: "Maximum of 20 webhooks" };
  if (d.id) {
    await audit(user.id, "webhook.update", { type: "Webhook", id: d.id }, { host: check.host, events: d.events, isActive: d.isActive });
    revalidatePath("/admin/webhooks");
    return { ok: true };
  }
  await audit(user.id, "webhook.create", { type: "Webhook", id }, { host: check.host, events: d.events, isActive: d.isActive });
  revalidatePath("/admin/webhooks");
  return { ok: true, createdSecret: secret ?? undefined, createdId: id }; // shown once, never retrievable again
}

export async function deleteWebhook(formData: FormData): Promise<void> {
  const user = await requirePermission("integrations:manage");
  const id = z.string().min(1).max(64).safeParse(formData.get("id"));
  if (!id.success) return;
  const removed = await updateWebhooks((list) => {
    const next = list.filter((h) => h.id !== id.data);
    return next.length === list.length ? { list: null, result: false } : { list: next, result: true };
  });
  if (!removed) return;
  await audit(user.id, "webhook.delete", { type: "Webhook", id: id.data });
  revalidatePath("/admin/webhooks");
}

export async function sendTestWebhook(_prev: WebhookTestState, formData: FormData): Promise<WebhookTestState> {
  const user = await requirePermission("integrations:manage");
  const id = z.string().min(1).max(64).safeParse(formData.get("id"));
  if (!id.success) return { ok: false, message: "Invalid request" };
  const hook = (await listWebhooks()).find((h) => h.id === id.data);
  if (!hook) return { ok: false, message: "Webhook not found" };
  const r: DeliveryResult = await deliver(hook, "webhook.test", { test: true });
  await audit(user.id, "webhook.test", { type: "Webhook", id: hook.id }, { ok: r.ok, httpStatus: r.httpStatus ?? null });
  revalidatePath("/admin/webhooks");
  return {
    ok: r.ok,
    message: r.ok ? `Delivered (HTTP ${r.httpStatus}, ${r.attempts} attempt${r.attempts > 1 ? "s" : ""})` : `Failed: ${r.error ?? "unknown error"} (${r.attempts} attempts)`,
  };
}
