// Pure sign-in policy + social account-linking decision (no db imports; fully unit-testable).
import type { AuthMethodSettings } from "./settings-types";

export type AuthMethod = "password" | "emailOtp" | "google" | "meta";

export function emailDomain(email: string): string {
  return email.toLowerCase().split("@").pop() ?? "";
}

export function staffDomainAllowed(email: string, domains: string[]): boolean {
  if (!domains.length) return true;
  return domains.map((d) => d.toLowerCase().replace(/^@/, "")).includes(emailDomain(email));
}

/** Whether `method` may be used by this kind of user. Staff password is always allowed (break-glass). */
export function isMethodAllowed(settings: AuthMethodSettings, isStaff: boolean, method: AuthMethod, email: string): boolean {
  if (isStaff) {
    if (method === "password") return true;
    if (!settings.staffMethods[method]) return false;
    return staffDomainAllowed(email, settings.allowedStaffEmailDomains);
  }
  return !!settings.customerMethods[method];
}

export type SocialUser = { id: string; isActive: boolean; isStaff: boolean; email: string };
export type SocialDenyCode =
  | "disabled"
  | "method_disabled"
  | "no_email"
  | "unverified"
  | "meta_existing"
  | "signup_closed"
  | "verify_required";
export type SocialDecision =
  | { action: "signin"; userId: string }
  | { action: "link"; userId: string }
  | { action: "create" }
  | { action: "deny"; code: SocialDenyCode };

export function decideSocialSignIn(input: {
  provider: "google" | "facebook";
  email: string | null;
  emailVerified: boolean;
  accountUser: SocialUser | null; // user already linked to (provider, providerAccountId)
  emailUser: SocialUser | null; // user owning the same email address
  settings: AuthMethodSettings;
}): SocialDecision {
  const { provider, settings } = input;
  const method: AuthMethod = provider === "google" ? "google" : "meta";
  const email = input.email?.toLowerCase().trim() || null;
  const check = (u: SocialUser): SocialDenyCode | null => {
    if (!u.isActive) return "disabled";
    return isMethodAllowed(settings, u.isStaff, method, u.email) ? null : "method_disabled";
  };

  if (input.accountUser) {
    const deny = check(input.accountUser);
    return deny ? { action: "deny", code: deny } : { action: "signin", userId: input.accountUser.id };
  }
  if (!email) return { action: "deny", code: "no_email" };

  if (input.emailUser) {
    // Facebook emails may be unverified: never auto-link by email.
    if (provider === "facebook") return { action: "deny", code: "meta_existing" };
    if (!input.emailVerified) return { action: "deny", code: "unverified" };
    const deny = check(input.emailUser);
    return deny ? { action: "deny", code: deny } : { action: "link", userId: input.emailUser.id };
  }

  // New user: always a customer; staff are only ever invited.
  if (!settings.allowCustomerSignup) return { action: "deny", code: "signup_closed" };
  if (!settings.customerMethods[method]) return { action: "deny", code: "method_disabled" };
  if (provider === "google" && !input.emailVerified) return { action: "deny", code: "unverified" };
  if (provider === "facebook" && settings.requireEmailVerification && !input.emailVerified) {
    return { action: "deny", code: "verify_required" };
  }
  return { action: "create" };
}

/** Only https URLs are accepted as profile images from social providers. */
export function safeHttpsImage(url: unknown): string | null {
  if (typeof url !== "string" || url.length > 1000) return null;
  try {
    const u = new URL(url);
    return u.protocol === "https:" && !u.username && !u.password ? u.toString() : null;
  } catch {
    return null;
  }
}

export const AUTH_ERROR_MESSAGES: Record<string, string> = {
  disabled: "This account is disabled. Contact support.",
  method_disabled: "This sign-in method is not enabled for your account.",
  no_email: "We could not read an email address from that account.",
  unverified: "Your email address is not verified with that provider.",
  meta_existing:
    "An account with this email already exists. Sign in with your password or an email code, then link Meta from account security.",
  signup_closed: "New account registration is currently closed.",
  verify_required: "Create an account with email and password first so we can verify your email.",
  social_failed: "Sign-in with that provider failed. Please try again.",
  AccessDenied: "Sign-in was not allowed. Try another method.",
  Configuration: "Sign-in is temporarily unavailable.",
  OAuthAccountNotLinked: "Sign in with the method you used originally.",
};
