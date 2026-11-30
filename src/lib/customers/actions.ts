"use server";

import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { Prisma } from "@/generated/prisma/client";
import { db } from "@/lib/db";
import { audit, requirePermission } from "@/lib/guard";
import { limitBy } from "@/lib/rate-limit";
import { normalizeTags } from "@/lib/orders/tags";
import { anonymizedIdentity, isAnonymizeConfirmed, scrubDraftMeta, scrubShippingAddress } from "./anonymize";
import { rulesSchema, sanitizeRules } from "./segments";

const idSchema = z.string().min(1).max(64);

function back(id: string, kind: "ok" | "error", msg: string): never {
  revalidatePath("/admin/customers");
  revalidatePath(`/admin/customers/${id}`);
  redirect(`/admin/customers/${id}?${kind}=${encodeURIComponent(msg)}`);
}
function backList(kind: "ok" | "error", msg: string, query = ""): never {
  revalidatePath("/admin/customers");
  const p = new URLSearchParams(query);
  p.set(kind, msg);
  redirect(`/admin/customers?${p.toString()}`);
}
const idFrom = (fd: FormData) => {
  const id = idSchema.safeParse(fd.get("id"));
  if (!id.success) redirect("/admin/customers");
  return id.data;
};
const str = (fd: FormData, k: string) => String(fd.get(k) ?? "");

const profileSchema = z.object({
  email: z.string().trim().toLowerCase().email().max(200),
  name: z.string().trim().max(120).optional(),
  phone: z.string().trim().max(30).regex(/^[0-9+()\-\s.]*$/, "Phone may only contain digits and + ( ) - .").optional(),
  notes: z.string().trim().max(5000).optional(),
});

export async function createCustomer(fd: FormData): Promise<void> {
  const user = await requirePermission("customers:write");
  if (!(await limitBy("customer-create", user.id, 30, 60))) redirect("/admin/customers/new?error=" + encodeURIComponent("Too many creations; wait a minute."));
  const p = profileSchema.safeParse({ email: str(fd, "email"), name: str(fd, "name") || undefined, phone: str(fd, "phone") || undefined, notes: str(fd, "notes") || undefined });
  if (!p.success) redirect("/admin/customers/new?error=" + encodeURIComponent(p.error.issues[0]?.message ?? "Check the fields."));
  try {
    const c = await db.customer.create({
      data: { email: p.data.email, name: p.data.name ?? null, phone: p.data.phone ?? null, notes: p.data.notes ?? null, tags: normalizeTags(str(fd, "tags")), marketingConsent: fd.get("marketingConsent") === "on" },
      select: { id: true },
    });
    await audit(user.id, "customer.create", { type: "Customer", id: c.id });
    revalidatePath("/admin/customers");
    redirect(`/admin/customers/${c.id}?ok=${encodeURIComponent("Customer created.")}`);
  } catch (e) {
    if (e instanceof Prisma.PrismaClientKnownRequestError && e.code === "P2002") redirect("/admin/customers/new?error=" + encodeURIComponent("A customer with that email already exists."));
    throw e;
  }
}

export async function updateCustomer(fd: FormData): Promise<void> {
  const user = await requirePermission("customers:write");
  const id = idFrom(fd);
  const p = profileSchema.safeParse({ email: str(fd, "email"), name: str(fd, "name") || undefined, phone: str(fd, "phone") || undefined, notes: str(fd, "notes") || undefined });
  if (!p.success) back(id, "error", p.error.issues[0]?.message ?? "Check the fields.");
  const cur = await db.customer.findUnique({ where: { id }, select: { email: true, userId: true } });
  if (!cur) redirect("/admin/customers");
  if (cur.userId && cur.email !== p.data.email) back(id, "error", "This customer has a login account; change the email from the user account so both stay in sync.");
  try {
    await db.customer.update({
      where: { id },
      data: { email: p.data.email, name: p.data.name ?? null, phone: p.data.phone ?? null, marketingConsent: fd.get("marketingConsent") === "on" },
    });
  } catch (e) {
    if (e instanceof Prisma.PrismaClientKnownRequestError && e.code === "P2002") back(id, "error", "Another customer already uses that email.");
    throw e;
  }
  await audit(user.id, "customer.update", { type: "Customer", id }, { emailChanged: cur.email !== p.data.email });
  back(id, "ok", "Customer saved.");
}

export async function setCustomerTags(fd: FormData): Promise<void> {
  const user = await requirePermission("customers:write");
  const id = idFrom(fd);
  const res = await db.customer.updateMany({ where: { id }, data: { tags: normalizeTags(str(fd, "tags")) } });
  if (res.count === 0) redirect("/admin/customers");
  await audit(user.id, "customer.tags", { type: "Customer", id });
  back(id, "ok", "Tags updated.");
}

export async function addCustomerNote(fd: FormData): Promise<void> {
  const user = await requirePermission("customers:write");
  const id = idFrom(fd);
  const text = z.string().trim().min(1).max(500).safeParse(str(fd, "text"));
  if (!text.success) back(id, "error", "Write a note (max 500 characters).");
  const c = await db.customer.findUnique({ where: { id }, select: { notes: true } });
  if (!c) redirect("/admin/customers");
  const line = `[${new Date().toISOString().slice(0, 10)} ${user.name ?? "staff"}] ${text.data.replace(/[\r\n]+/g, " ")}`;
  const next = [line, c.notes].filter(Boolean).join("\n").slice(0, 8000);
  await db.customer.update({ where: { id }, data: { notes: next } });
  await audit(user.id, "customer.note", { type: "Customer", id });
  back(id, "ok", "Note added.");
}

const addressSchema = z.object({
  line1: z.string().trim().min(1).max(200),
  line2: z.string().trim().max(200).optional(),
  city: z.string().trim().min(1).max(100),
  state: z.string().trim().min(1).max(100),
  postalCode: z.string().trim().min(2).max(12).regex(/^[A-Za-z0-9 -]+$/),
  country: z.string().trim().length(2).transform((s) => s.toUpperCase()),
  phone: z.string().trim().max(30).optional(),
});
const addressFields = (fd: FormData) => addressSchema.safeParse({ line1: str(fd, "line1"), line2: str(fd, "line2") || undefined, city: str(fd, "city"), state: str(fd, "state"), postalCode: str(fd, "postalCode"), country: str(fd, "country") || "IN", phone: str(fd, "phone") || undefined });

export async function addAddress(fd: FormData): Promise<void> {
  const user = await requirePermission("customers:write");
  const id = idFrom(fd);
  const p = addressFields(fd);
  if (!p.success) back(id, "error", `Check the address: ${p.error.issues[0]?.path.join(".")} is invalid.`);
  const c = await db.customer.findUnique({ where: { id }, select: { id: true, _count: { select: { addresses: true } } } });
  if (!c) redirect("/admin/customers");
  if (c._count.addresses >= 20) back(id, "error", "A customer can have at most 20 addresses.");
  const a = await db.address.create({ data: { customerId: id, ...p.data, line2: p.data.line2 ?? null, phone: p.data.phone ?? null }, select: { id: true } });
  await audit(user.id, "customer.address_add", { type: "Customer", id }, { addressId: a.id });
  back(id, "ok", "Address added.");
}

export async function updateAddress(fd: FormData): Promise<void> {
  const user = await requirePermission("customers:write");
  const id = idFrom(fd);
  const addressId = idSchema.safeParse(fd.get("addressId"));
  const p = addressFields(fd);
  if (!addressId.success || !p.success) back(id, "error", "Check the address fields.");
  // IDOR guard: the address must belong to THIS customer.
  const res = await db.address.updateMany({ where: { id: addressId.data, customerId: id }, data: { ...p.data, line2: p.data.line2 ?? null, phone: p.data.phone ?? null } });
  if (res.count === 0) back(id, "error", "Address not found.");
  await audit(user.id, "customer.address_update", { type: "Customer", id }, { addressId: addressId.data });
  back(id, "ok", "Address updated.");
}

export async function deleteAddress(fd: FormData): Promise<void> {
  const user = await requirePermission("customers:write");
  const id = idFrom(fd);
  const addressId = idSchema.safeParse(fd.get("addressId"));
  if (!addressId.success) back(id, "error", "Address not found.");
  const res = await db.address.deleteMany({ where: { id: addressId.data, customerId: id } });
  if (res.count === 0) back(id, "error", "Address not found.");
  await audit(user.id, "customer.address_delete", { type: "Customer", id }, { addressId: addressId.data });
  back(id, "ok", "Address removed.");
}

const bulkSchema = z.object({
  ids: z.array(idSchema).min(1).max(200),
  op: z.enum(["add_tag", "remove_tag", "consent_on", "consent_off"]),
  value: z.string().max(60).optional(),
});

export async function bulkCustomerAction(fd: FormData): Promise<void> {
  const user = await requirePermission("customers:write");
  const returnQuery = str(fd, "returnQuery").slice(0, 500);
  const p = bulkSchema.safeParse({ ids: fd.getAll("ids").map(String), op: fd.get("op"), value: str(fd, "value") || undefined });
  if (!p.success) backList("error", "Select customers and an action.", returnQuery);
  if (!(await limitBy("customer-bulk", user.id, 20, 60))) backList("error", "Too many bulk actions; wait a minute.", returnQuery);
  const { ids, op } = p.data;
  if (op === "consent_on" || op === "consent_off") {
    await db.customer.updateMany({ where: { id: { in: ids } }, data: { marketingConsent: op === "consent_on" } });
  } else {
    const tags = normalizeTags(p.data.value);
    if (!tags.length) backList("error", "Enter a valid tag.", returnQuery);
    await db.$transaction(async (tx) => {
      const rows = await tx.customer.findMany({ where: { id: { in: ids } }, select: { id: true, tags: true } });
      for (const r of rows) {
        const next = op === "add_tag" ? normalizeTags([...r.tags, ...tags]) : r.tags.filter((t) => !tags.includes(t));
        await tx.customer.update({ where: { id: r.id }, data: { tags: next } });
      }
    });
  }
  await audit(user.id, `customer.bulk_${op}`, undefined, { count: ids.length });
  backList("ok", `Updated ${ids.length} customer${ids.length === 1 ? "" : "s"}.`, returnQuery);
}

export async function saveSegment(fd: FormData): Promise<void> {
  const user = await requirePermission("customers:write");
  const name = z.string().trim().min(1).max(60).safeParse(str(fd, "name"));
  let rules: unknown = [];
  try {
    rules = JSON.parse(str(fd, "rules") || "[]");
  } catch {
    rules = [];
  }
  const clean = rulesSchema.safeParse(rules).success ? sanitizeRules(rules) : [];
  if (!name.success) redirect("/admin/customers/segments?error=" + encodeURIComponent("Give the segment a name."));
  if (clean.length === 0) redirect("/admin/customers/segments?error=" + encodeURIComponent("Add at least one valid rule."));
  if ((await db.customerSegment.count()) >= 100) redirect("/admin/customers/segments?error=" + encodeURIComponent("Segment limit reached (100)."));
  const seg = await db.customerSegment.create({ data: { name: name.data, rules: clean as unknown as Prisma.InputJsonValue }, select: { id: true } });
  await audit(user.id, "segment.create", { type: "CustomerSegment", id: seg.id }, { rules: clean.length });
  revalidatePath("/admin/customers/segments");
  redirect("/admin/customers/segments?ok=" + encodeURIComponent("Segment saved."));
}

export async function deleteSegment(fd: FormData): Promise<void> {
  const user = await requirePermission("customers:write");
  const id = idFrom(fd);
  await db.customerSegment.deleteMany({ where: { id } });
  await audit(user.id, "segment.delete", { type: "CustomerSegment", id });
  revalidatePath("/admin/customers/segments");
  redirect("/admin/customers/segments?ok=" + encodeURIComponent("Segment deleted."));
}

/**
 * GDPR-style erasure: replaces identity + addresses with anonymized values while KEEPING order totals/items for
 * accounting. Irreversible. Does not touch the linked login User (the account owner is unlinked; deactivate or delete the
 * user from Users & roles).
 */
export async function anonymizeCustomer(fd: FormData): Promise<void> {
  const user = await requirePermission("customers:write");
  const id = idFrom(fd);
  if (!isAnonymizeConfirmed(fd.get("confirm"))) back(id, "error", "Type ANONYMIZE to confirm.");
  if (!(await limitBy("customer-anonymize", user.id, 10, 600))) back(id, "error", "Too many attempts; try later.");
  const c = await db.customer.findUnique({ where: { id }, select: { id: true, email: true } });
  if (!c) redirect("/admin/customers");
  const ident = anonymizedIdentity(id);
  await db.$transaction(async (tx) => {
    await tx.abandonedCheckout.deleteMany({ where: { email: { equals: c.email, mode: "insensitive" } } });
    await tx.customer.update({
      where: { id },
      data: { email: ident.email, name: ident.name, phone: null, notes: null, tags: ["anonymized"], marketingConsent: false, userId: null },
    });
    await tx.address.deleteMany({ where: { customerId: id } });
    await tx.wishlistItem.deleteMany({ where: { customerId: id } });
    await tx.productReview.updateMany({ where: { customerId: id }, data: { authorName: "Anonymous" } });
    const orders = await tx.order.findMany({ where: { customerId: id }, select: { id: true, shippingAddress: true, utm: true } });
    for (const o of orders) {
      await tx.order.update({
        where: { id: o.id },
        data: { shippingAddress: scrubShippingAddress(o.shippingAddress) ?? Prisma.DbNull, customerNote: null, notes: null, ...(o.utm ? { utm: scrubDraftMeta(o.utm) as Prisma.InputJsonValue } : {}) },
      });
    }
  });
  await audit(user.id, "customer.anonymize", { type: "Customer", id });
  back(id, "ok", "Customer anonymized. Order totals were kept.");
}

/** Live segment size for the rule builder (read-only). */
export async function previewSegmentCount(rules: unknown): Promise<number> {
  const user = await requirePermission("customers:read");
  if (!(await limitBy("segment-preview", user.id, 120, 60))) return -1;
  const { countCustomers } = await import("./queries");
  return countCustomers(sanitizeRules(rules));
}
