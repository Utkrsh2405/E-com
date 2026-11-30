"use server";

import { redirect } from "next/navigation";
import bcrypt from "bcryptjs";
import { z } from "zod";
import { AuthError } from "next-auth";
import { signIn } from "@/auth";
import { db } from "@/lib/db";
import { limitBy } from "@/lib/rate-limit";
import { getAuthSettings } from "@/lib/auth/settings";
import { issueOtp } from "@/lib/auth/otp";
import { ensureCustomer } from "@/lib/auth/accounts";
import { validatePasswordPolicy } from "@/lib/auth/password";
import { setPendingEmail } from "@/lib/auth/pending";
import { safeNextPath } from "@/lib/auth/redirect";
import { requestIp, sendOtpAfter } from "@/lib/auth/flow";

export type SignupState = { error?: string; fieldErrors?: Partial<Record<"name" | "email" | "password", string>> };

const schema = z.object({
  name: z.string().trim().min(1, "Enter your name.").max(100),
  email: z.string().trim().toLowerCase().email("Enter a valid email address.").max(254),
  password: z.string().max(128),
});

export async function signup(_prev: SignupState, formData: FormData): Promise<SignupState> {
  const settings = await getAuthSettings();
  if (!settings.allowCustomerSignup) return { error: "New account registration is currently closed." };
  const ip = await requestIp();
  if (!(await limitBy("signup:ip", ip, 10, 3600))) return { error: "Too many attempts. Please try again later." };

  const parsed = schema.safeParse({ name: formData.get("name"), email: formData.get("email"), password: formData.get("password") });
  if (!parsed.success) {
    const fe: SignupState["fieldErrors"] = {};
    for (const i of parsed.error.issues) fe[i.path[0] as "name" | "email" | "password"] ??= i.message;
    return { fieldErrors: fe };
  }
  const { name, email, password } = parsed.data;
  const policy = validatePasswordPolicy(password, settings.minPasswordLength);
  if (policy) return { fieldErrors: { password: policy } };

  // Hash before looking the email up so timing is the same whether or not it is already registered.
  const passwordHash = await bcrypt.hash(password, 12);
  const existing = await db.user.findUnique({ where: { email }, select: { id: true } });

  if (existing) {
    if (!settings.requireEmailVerification) {
      return { error: "We could not create your account. If you already have one, sign in or reset your password." };
    }
    // Same visible outcome as a real signup; no mail is sent to the existing account from here.
    await issueOtp(email, "VERIFY_EMAIL", { ip, ttlMinutes: settings.otpTtlMinutes, eligible: false });
    await setPendingEmail(email);
    redirect("/account/verify-email");
  }

  const role = await db.role.findUnique({ where: { name: "CUSTOMER" }, select: { id: true } });
  if (!role) return { error: "Sign up is temporarily unavailable." };
  let userId: string;
  try {
    const user = await db.user.create({ data: { email, name, passwordHash, roleId: role.id } });
    userId = user.id;
  } catch {
    return { error: "We could not create your account. If you already have one, sign in or reset your password." };
  }
  await ensureCustomer(userId, email, name);
  await db.auditLog.create({ data: { userId, action: "auth.signup" } }).catch(() => {});

  if (settings.requireEmailVerification) {
    const r = await issueOtp(email, "VERIFY_EMAIL", { ip, ttlMinutes: settings.otpTtlMinutes, eligible: true });
    if (r.status === "sent") sendOtpAfter(email, r.code, "VERIFY_EMAIL", settings.otpTtlMinutes);
    await setPendingEmail(email);
    redirect("/account/verify-email");
  }

  try {
    await signIn("credentials", { email, password, redirect: false });
  } catch (e) {
    if (e instanceof AuthError) redirect("/account/login");
    throw e;
  }
  redirect(safeNextPath(formData.get("next"), "/account"));
}
