"use server";

// Self-service actions shared by /admin/profile and the storefront /account area.
// Every action acts ONLY on the signed-in user (id comes from the session, never from the form).
import { revalidatePath } from "next/cache";
import bcrypt from "bcryptjs";
import { z } from "zod";
import { auth } from "@/auth";
import { db } from "@/lib/db";
import { audit } from "@/lib/guard";
import { limitBy } from "@/lib/rate-limit";
import { getAuthSettings } from "@/lib/auth/settings";
import { ensureCustomer } from "@/lib/auth/accounts";
import { validatePasswordPolicy as authPolicy } from "@/lib/auth/password";
import { isMailConfigured, passwordChangedEmail, sendMail } from "@/lib/mail";
import { getCustomerForUser } from "./data";
import { checkOtp, sendOtpEmail } from "./otp-mail";
import { validatePasswordPolicy } from "./password";
import type { FormState } from "./types";

async function me() {
  const session = await auth();
  const id = session?.user?.id;
  if (!id) return null;
  return db.user.findUnique({
    where: { id },
    select: { id: true, email: true, name: true, passwordHash: true, emailVerifiedAt: true, isActive: true },
  }).then((u) => (u?.isActive ? u : null));
}

const fieldErrorsOf = (e: z.ZodError) => {
  const out: Record<string, string> = {};
  for (const i of e.issues) out[String(i.path[0] ?? "form")] ??= i.message;
  return out;
};
const NOT_SIGNED_IN: FormState = { error: "Please sign in again." };
const maskEmail = (e: string) => e.replace(/^(.).*(@.*)$/, "$1***$2");

function revalidateAll() {
  revalidatePath("/admin/profile");
  revalidatePath("/account", "layout");
}

// ---------- profile ----------

const profileSchema = z.object({
  name: z.string().trim().min(1, "Name is required").max(80),
  phone: z.string().trim().regex(/^[+0-9 ()-]{7,20}$/, "Enter a valid phone number").optional().or(z.literal("")),
});

export async function updateProfile(_prev: FormState, formData: FormData): Promise<FormState> {
  const user = await me();
  if (!user) return NOT_SIGNED_IN;
  if (!(await limitBy("profile:update", user.id, 20, 600))) return { error: "Too many changes. Try again later." };
  const wantsPhone = formData.has("phone");
  const parsed = profileSchema.safeParse({ name: formData.get("name"), ...(wantsPhone ? { phone: formData.get("phone") ?? "" } : {}) });
  if (!parsed.success) return { error: "Check the highlighted fields.", fieldErrors: fieldErrorsOf(parsed.error) };
  const { name, phone } = parsed.data;
  await db.user.update({ where: { id: user.id }, data: { name } });
  if (wantsPhone) {
    let customer = await getCustomerForUser(user);
    if (!customer) {
      await ensureCustomer(user.id, user.email, name);
      customer = await getCustomerForUser(user);
    }
    // Only ever touch a Customer that is this user's (linked by userId, or verified-email match).
    if (customer && (customer.userId === user.id || customer.userId === null)) {
      await db.customer.update({ where: { id: customer.id }, data: { name, phone: phone || null, userId: customer.userId ?? user.id } });
    } else if (phone) {
      return { error: "Verify your email address before adding a phone number." };
    }
  }
  await audit(user.id, "account.profile_updated", { type: "User", id: user.id }, { phoneChanged: wantsPhone });
  revalidateAll();
  return { ok: true, message: "Profile saved." };
}

// ---------- password ----------

const pwSchema = z.object({
  current: z.string().max(200).optional(),
  next: z.string().max(200),
  confirm: z.string().max(200),
});

export async function changePassword(_prev: FormState, formData: FormData): Promise<FormState> {
  const user = await me();
  if (!user) return NOT_SIGNED_IN;
  if (!(await limitBy("pwchange:user", user.id, 6, 900))) return { error: "Too many attempts. Try again in a few minutes." };
  const parsed = pwSchema.safeParse({
    current: (formData.get("current") as string | null) ?? undefined,
    next: formData.get("next") ?? "",
    confirm: formData.get("confirm") ?? "",
  });
  if (!parsed.success) return { error: "Invalid input." };
  const { current, next, confirm } = parsed.data;

  if (user.passwordHash) {
    // bcrypt.compare cost is spent either way; a wrong current password never reveals anything else.
    if (!current || !(await bcrypt.compare(current, user.passwordHash))) {
      await audit(user.id, "account.password_change_failed", { type: "User", id: user.id });
      return { error: "Your current password is incorrect.", fieldErrors: { current: "Incorrect password" } };
    }
  }
  const { minPasswordLength } = await getAuthSettings();
  const policy = authPolicy(next, minPasswordLength) ?? validatePasswordPolicy(next, minPasswordLength);
  if (policy) return { error: policy, fieldErrors: { next: policy } };
  if (next !== confirm) return { error: "The passwords do not match.", fieldErrors: { confirm: "Does not match" } };
  if (current && next === current) return { error: "Choose a password you have not used just now.", fieldErrors: { next: "Must differ from the current password" } };

  const passwordHash = await bcrypt.hash(next, 12);
  // passwordChangedAt = now ends every older session (including this one) within about a minute.
  await db.user.update({ where: { id: user.id }, data: { passwordHash, passwordChangedAt: new Date() } });
  await audit(user.id, "account.password_changed", { type: "User", id: user.id });
  if (await isMailConfigured().catch(() => false)) await sendMail({ to: user.email, ...passwordChangedEmail() }).catch(() => {});
  revalidateAll();
  return { ok: true, message: "Password updated. For your security every session, including this one, will sign out within about a minute. Sign in again with the new password." };
}

// ---------- email change (OTP sent to the NEW address) ----------

const emailSchema = z.string().trim().toLowerCase().email("Enter a valid email").max(254);

export async function requestEmailChange(_prev: FormState, formData: FormData): Promise<FormState> {
  const user = await me();
  if (!user) return NOT_SIGNED_IN;
  if (!(await limitBy("emailchange:user", user.id, 5, 3600))) return { error: "Too many attempts. Try again later." };
  const email = emailSchema.safeParse(formData.get("email"));
  if (!email.success) return { error: email.error.issues[0]?.message ?? "Invalid email", fieldErrors: { email: "Enter a valid email" } };
  if (user.passwordHash) {
    const cur = String(formData.get("current") ?? "");
    if (!cur || !(await bcrypt.compare(cur.slice(0, 200), user.passwordHash))) {
      return { error: "Your current password is incorrect.", fieldErrors: { current: "Incorrect password" } };
    }
  }
  if (email.data === user.email) return { error: "That is already your email.", fieldErrors: { email: "Same as current" } };
  if (!(await isMailConfigured())) return { error: "Email delivery is not configured, so a code cannot be sent." };
  // Identical response whether or not the address is taken: no enumeration. A taken address simply never gets a code.
  const taken = !!(await db.user.findUnique({ where: { email: email.data }, select: { id: true } }));
  const res = await sendOtpEmail(email.data, "CHANGE_EMAIL", !taken);
  if (res === "throttled") return { error: "A code was sent recently. Wait a minute before requesting another." };
  if (res === "mail_failed") return { error: "The email could not be sent. Try again later." };
  return { ok: true, pendingEmail: email.data, message: "If this address can be used, a 6-digit code is on its way. Enter it below." };
}

export async function confirmEmailChange(_prev: FormState, formData: FormData): Promise<FormState> {
  const user = await me();
  if (!user) return NOT_SIGNED_IN;
  const email = emailSchema.safeParse(formData.get("email"));
  const code = z.string().trim().regex(/^\d{6}$/).safeParse(String(formData.get("code") ?? "").replace(/\s/g, ""));
  if (!email.success) return { error: "Invalid request." };
  if (!code.success) return { ok: false, pendingEmail: email.data, error: "Enter the 6-digit code." };
  if (!(await limitBy("emailchange:confirm", user.id, 10, 900))) return { pendingEmail: email.data, error: "Too many attempts. Try again later." };
  if (!(await checkOtp(email.data, "CHANGE_EMAIL", code.data))) {
    return { pendingEmail: email.data, error: "That code is invalid or has expired." };
  }
  try {
    await db.$transaction([
      db.user.update({ where: { id: user.id }, data: { email: email.data, emailVerifiedAt: new Date() } }),
      db.customer.updateMany({ where: { userId: user.id }, data: { email: email.data } }),
    ]);
  } catch {
    return { error: "That address cannot be used. Choose another one." };
  }
  await audit(user.id, "account.email_changed", { type: "User", id: user.id }, { from: maskEmail(user.email), to: maskEmail(email.data) });
  revalidateAll();
  return { ok: true, message: "Email updated. Sign in again if your session still shows the old address." };
}

// ---------- connected accounts ----------

export async function disconnectAccount(_prev: FormState, formData: FormData): Promise<FormState> {
  const user = await me();
  if (!user) return NOT_SIGNED_IN;
  const id = z.string().min(1).max(64).regex(/^[A-Za-z0-9_-]+$/).safeParse(formData.get("accountId"));
  if (!id.success) return { error: "Invalid account" };
  // Scoped by userId: another user's account id is simply "not found".
  const acct = await db.authAccount.findFirst({ where: { id: id.data, userId: user.id }, select: { id: true, provider: true } });
  if (!acct) return { error: "Account not found" };
  const others = await db.authAccount.count({ where: { userId: user.id, id: { not: acct.id } } });
  if (!user.passwordHash && others === 0) {
    return { error: "This is your only sign-in method. Set a password first (use \"Forgot password\" to create one), then disconnect." };
  }
  await db.authAccount.delete({ where: { id: acct.id } });
  await audit(user.id, "account.social_disconnected", { type: "User", id: user.id }, { provider: acct.provider });
  revalidateAll();
  return { ok: true, message: "Account disconnected." };
}
