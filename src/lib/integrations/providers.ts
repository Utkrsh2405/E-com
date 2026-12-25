// Registry of integration providers. Pure data (safe to import from client and server).
export type VaultCategory = "PAYMENT" | "COURIER" | "ADS" | "AI" | "EMAIL" | "AUTH" | "ANALYTICS";

export type CredentialField = {
  key: string;
  label: string;
  /** Secret fields are masked in the UI and blank on submit = keep existing value. */
  secret: boolean;
  required: boolean;
};

export type SettingField = {
  key: string;
  label: string;
  type: "text" | "number" | "select";
  options?: readonly string[];
  /** Regex source for text fields. */
  pattern?: string;
  hint?: string;
  required?: boolean;
};

export type ProviderDef = {
  provider: string;
  category: VaultCategory;
  label: string;
  description: string;
  credentials: readonly CredentialField[];
  settings: readonly SettingField[];
};

const cred = (key: string, label: string, secret = true, required = true): CredentialField => ({
  key, label, secret, required,
});
const MODE: SettingField = { key: "mode", label: "Mode", type: "select", options: ["test", "live"], required: true };
const PICKUP: SettingField[] = [
  { key: "pickupLocation", label: "Pickup location name", type: "text", required: true },
  { key: "pickupPincode", label: "Pickup pincode", type: "text", pattern: "^[1-9][0-9]{5}$", required: true },
];

const FROM_EMAIL = (hint: string): SettingField => ({
  key: "from_email", label: "From email", type: "text", required: true, hint,
  pattern: "^[^\\s@<>\"]{1,64}@[A-Za-z0-9.-]{1,190}\\.[A-Za-z]{2,}$",
});
const FROM_NAME: SettingField = { key: "from_name", label: "From name", type: "text", pattern: "^[^<>\"\\r\\n]{0,80}$" };

export const PROVIDERS: readonly ProviderDef[] = [
  {
    provider: "razorpay", category: "PAYMENT", label: "Razorpay", description: "Cards, UPI, netbanking via Razorpay.",
    credentials: [cred("key_id", "Key ID", false), cred("key_secret", "Key secret"), cred("webhook_secret", "Webhook secret")],
    settings: [MODE],
  },
  {
    provider: "stripe", category: "PAYMENT", label: "Stripe", description: "International cards via Stripe.",
    credentials: [cred("secret_key", "Secret key"), cred("webhook_secret", "Webhook secret")],
    settings: [MODE],
  },
  {
    provider: "cashfree", category: "PAYMENT", label: "Cashfree", description: "Payments via Cashfree.",
    credentials: [cred("app_id", "App ID", false), cred("secret_key", "Secret key"), cred("webhook_secret", "Webhook secret")],
    settings: [MODE],
  },
  {
    provider: "cod", category: "PAYMENT", label: "Cash on delivery", description: "Pay on delivery. No credentials required.",
    credentials: [],
    settings: [
      { key: "maxOrderPaise", label: "Max order value (paise)", type: "number", hint: "Leave blank for no limit." },
      { key: "extraFeePaise", label: "COD fee (paise)", type: "number", hint: "Added to the order total." },
    ],
  },
  {
    provider: "shiprocket", category: "COURIER", label: "Shiprocket", description: "Aggregator shipping via Shiprocket.",
    credentials: [cred("email", "API user email", false), cred("password", "API user password"), cred("webhook_token", "Webhook token (x-api-key)", true, false)],
    settings: [MODE, ...PICKUP],
  },
  {
    provider: "delhivery", category: "COURIER", label: "Delhivery", description: "Direct shipping via Delhivery.",
    credentials: [cred("api_token", "API token"), cred("webhook_token", "Webhook token")],
    settings: [MODE, ...PICKUP],
  },
  // ───────────── ADS (non-secret IDs live in settings so the storefront can render them) ─────────────
  {
    provider: "meta", category: "ADS", label: "Meta Pixel + Conversions API",
    description: "Browser pixel plus server-side Conversions API (deduplicated by event_id).",
    credentials: [cred("capi_access_token", "Conversions API access token", true, false)],
    settings: [
      { key: "pixel_id", label: "Pixel ID", type: "text", pattern: "^[0-9]{5,20}$", required: true },
      { key: "test_event_code", label: "Test event code", type: "text", pattern: "^[A-Za-z0-9_-]{3,30}$", hint: "Optional. Remove after testing." },
    ],
  },
  {
    provider: "ga4", category: "ADS", label: "Google Analytics 4",
    description: "gtag.js plus server-side Measurement Protocol purchases.",
    credentials: [cred("api_secret", "Measurement Protocol API secret", true, false)],
    settings: [
      { key: "measurement_id", label: "Measurement ID", type: "text", pattern: "^G-[A-Z0-9]{6,12}$", required: true, hint: "e.g. G-XXXXXXXXXX" },
    ],
  },
  {
    provider: "google_ads", category: "ADS", label: "Google Ads",
    description: "Conversion tracking via gtag.js.",
    credentials: [],
    settings: [
      { key: "conversion_id", label: "Conversion ID", type: "text", pattern: "^(AW-)?[0-9]{6,12}$", required: true, hint: "e.g. AW-123456789" },
      { key: "purchase_label", label: "Purchase conversion label", type: "text", pattern: "^[A-Za-z0-9_-]{6,40}$" },
      { key: "enhanced_conversions", label: "Enhanced conversions", type: "select", options: ["off", "on"], required: true },
    ],
  },
  // ───────────── AI (BYOK; used by the admin AI report generator) ─────────────
  {
    provider: "openai", category: "AI", label: "OpenAI", description: "Bring your own OpenAI API key across the admin (blog, catalog, pages, reports).",
    credentials: [cred("api_key", "API key")],
    settings: [{ key: "model", label: "Model", type: "text", pattern: "^[A-Za-z0-9][A-Za-z0-9._:-]{0,79}$", required: true, hint: "Suggested: gpt-4o-mini" }],
  },
  {
    provider: "gemini", category: "AI", label: "Google Gemini", description: "Bring your own Gemini API key across the admin (blog, catalog, pages, reports).",
    credentials: [cred("api_key", "API key")],
    settings: [{ key: "model", label: "Model", type: "text", pattern: "^[A-Za-z0-9][A-Za-z0-9._:-]{0,79}$", required: true, hint: "Suggested: gemini-2.0-flash" }],
  },
  {
    provider: "anthropic", category: "AI", label: "Anthropic", description: "Bring your own Anthropic API key across the admin (blog, catalog, pages, reports).",
    credentials: [cred("api_key", "API key")],
    settings: [{ key: "model", label: "Model", type: "text", pattern: "^[A-Za-z0-9][A-Za-z0-9._:-]{0,79}$", required: true, hint: "Suggested: claude-sonnet-4-5" }],
  },
  // ───────────── EMAIL (transactional: OTP codes, invites, receipts). Exactly one should be active. ─────────────
  {
    provider: "resend", category: "EMAIL", label: "Resend", description: "Transactional email via Resend.",
    credentials: [cred("api_key", "API key")],
    settings: [FROM_EMAIL("Must be on a domain verified with Resend."), FROM_NAME],
  },
  {
    provider: "sendgrid", category: "EMAIL", label: "SendGrid", description: "Transactional email via Twilio SendGrid.",
    credentials: [cred("api_key", "API key")],
    settings: [FROM_EMAIL("Must be a verified sender or domain."), FROM_NAME],
  },
  {
    provider: "brevo", category: "EMAIL", label: "Brevo", description: "Transactional email via Brevo (Sendinblue).",
    credentials: [cred("api_key", "API key")],
    settings: [FROM_EMAIL("Must be a verified sender."), FROM_NAME],
  },
  {
    provider: "gmail", category: "EMAIL", label: "Gmail", description: "Send from your Gmail or Google Workspace address. Needs a Google app password (turn on 2-Step Verification, then create one at myaccount.google.com/apppasswords).",
    credentials: [cred("password", "App password (16 letters, not your normal password)")],
    settings: [FROM_EMAIL("Your full Gmail address. Mail is sent from this address."), FROM_NAME],
  },
  {
    provider: "smtp", category: "EMAIL", label: "SMTP server", description: "Send via any SMTP server (your own mail server or a provider's SMTP endpoint).",
    credentials: [cred("username", "Username", false, false), cred("password", "Password", true, false)],
    settings: [
      { key: "host", label: "SMTP host", type: "text", required: true, pattern: "^[A-Za-z0-9.-]{1,253}$", hint: "e.g. smtp.gmail.com" },
      { key: "port", label: "Port", type: "number", required: true, hint: "465 for implicit TLS, 587 for STARTTLS, 25 otherwise." },
      { key: "secure", label: "Encryption", type: "select", options: ["starttls", "tls", "none"], required: true, hint: "tls = implicit TLS (usually port 465). starttls = upgrade after connecting (usually port 587)." },
      FROM_EMAIL("The address mail appears to come from."),
      FROM_NAME,
    ],
  },
  {
    provider: "console", category: "EMAIL", label: "Developer console",
    description: "Development only: prints emails and sign-in codes to the server console. Disabled in production.",
    credentials: [],
    settings: [],
  },
  // ───────────── AUTH (social sign-in credentials; method toggles live in the 'auth-settings' row) ─────────────
  {
    provider: "google", category: "AUTH", label: "Google sign-in", description: "OAuth client for 'Continue with Google'.",
    credentials: [cred("client_secret", "Client secret")],
    settings: [
      { key: "clientId", label: "Client ID", type: "text", pattern: "^[0-9]{6,}-[A-Za-z0-9_-]{6,}\\.apps\\.googleusercontent\\.com$", required: true, hint: "Ends with .apps.googleusercontent.com" },
    ],
  },
  {
    provider: "facebook", category: "AUTH", label: "Meta (Facebook) login", description: "Meta app for 'Continue with Facebook'.",
    credentials: [cred("app_secret", "App secret")],
    settings: [{ key: "appId", label: "App ID", type: "text", pattern: "^[0-9]{5,20}$", required: true }],
  },
  // ───────────── ANALYTICS ─────────────
  {
    provider: "clarity", category: "ANALYTICS", label: "Microsoft Clarity",
    description: "Free heatmaps and session recordings. Loads on the storefront only after consent (when required).",
    credentials: [],
    settings: [
      { key: "project_id", label: "Project ID", type: "text", pattern: "^[a-z0-9]{6,20}$", required: true, hint: "From Clarity > Settings > Overview (lowercase letters and digits)." },
      { key: "masking", label: "Masking mode", type: "select", options: ["balanced", "strict", "relaxed"], required: true, hint: "Strict masks all page text and inputs; balanced and relaxed rely on Clarity's default input masking." },
      { key: "requireConsent", label: "Require marketing consent", type: "select", options: ["true", "false"], required: true, hint: "Recommended: true. Clarity loads only after the visitor accepts cookies." },
    ],
  },
  {
    provider: "google_search_console", category: "ANALYTICS", label: "Google Search Console",
    description: "Prove site ownership to Google with a meta tag or an HTML file. Google verifies on its side.",
    credentials: [],
    settings: [
      { key: "meta_token", label: "HTML tag verification token", type: "text", pattern: "^[A-Za-z0-9_-]{20,100}$", hint: "The content value of the google-site-verification meta tag." },
      { key: "html_file", label: "HTML file verification file name", type: "text", pattern: "^google[0-9a-f]{8,32}\\.html$", hint: "e.g. google0123456789abcdef.html" },
    ],
  },
];

export function getProviderDef(category: string, provider: string): ProviderDef | undefined {
  return PROVIDERS.find((p) => p.category === category && p.provider === provider);
}

export function providersFor(category: VaultCategory): ProviderDef[] {
  return PROVIDERS.filter((p) => p.category === category);
}

export type IntegrationFormState = { ok?: boolean; error?: string; fieldErrors?: Record<string, string> } | undefined;
