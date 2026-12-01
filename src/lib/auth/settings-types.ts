// Shared contract for sign-in settings. Client-safe (no node/db imports).
// Storage: IntegrationConfig rows with category AUTH
//   provider "auth-settings" -> settingsJson = AuthMethodSettings (non-secret flags)
//   provider "google"        -> settingsJson {clientId}, encryptedCredentials {client_secret}
//   provider "facebook"      -> settingsJson {appId},    encryptedCredentials {app_secret}   (Meta login)
// Email provider: IntegrationConfig category EMAIL (provider "resend" | "sendgrid" | "brevo" | "console").

export type AuthMethodSettings = {
  /** Public visitors may create customer accounts (role CUSTOMER). */
  allowCustomerSignup: boolean;
  /** Methods offered to customers on /account/login. */
  customerMethods: { password: boolean; emailOtp: boolean; google: boolean; meta: boolean };
  /** Methods offered to staff on /login. Password is always allowed for staff as a break-glass path. */
  staffMethods: { password: true; emailOtp: boolean; google: boolean; meta: boolean };
  /** If non-empty, Google/Meta/OTP staff sign-in only for these email domains (lowercase, no @). */
  allowedStaffEmailDomains: string[];
  /** Customers must verify their email (OTP) before first login. */
  requireEmailVerification: boolean;
  /** OTP lifetime in minutes (5-30). */
  otpTtlMinutes: number;
  /** Minimum password length for new passwords (8-64). */
  minPasswordLength: number;
};

export const DEFAULT_AUTH_SETTINGS: AuthMethodSettings = {
  allowCustomerSignup: true,
  customerMethods: { password: true, emailOtp: true, google: false, meta: false },
  staffMethods: { password: true, emailOtp: false, google: false, meta: false },
  allowedStaffEmailDomains: [],
  requireEmailVerification: false,
  otpTtlMinutes: 10,
  minPasswordLength: 10,
};

export type SocialProviderId = "google" | "facebook";

/** Server-side resolved view (secrets decrypted). Produced by getAuthSettings() in src/lib/auth/settings.ts. */
export type ResolvedAuthSettings = AuthMethodSettings & {
  google: { clientId: string; clientSecret: string } | null; // null = not configured/enabled
  facebook: { appId: string; appSecret: string } | null;
};

/** Public view safe to send to the browser (no secrets). */
export type PublicAuthSettings = AuthMethodSettings & { googleEnabled: boolean; metaEnabled: boolean };
