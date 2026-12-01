// Pure, client-safe password helpers (strength meter + policy).
const COMMON = new Set(["password", "password1", "123456789", "1234567890", "qwertyuiop", "iloveyou", "admin12345", "welcome123", "letmein123"]);

export const MAX_PASSWORD_BYTES = 72; // bcrypt ignores everything after 72 bytes

export type Strength = { score: 0 | 1 | 2 | 3 | 4; label: "Too weak" | "Weak" | "Fair" | "Good" | "Strong" };

export function passwordStrength(pw: string): Strength {
  if (!pw) return { score: 0, label: "Too weak" };
  let pts = 0;
  if (pw.length >= 8) pts++;
  if (pw.length >= 12) pts++;
  if (pw.length >= 16) pts++;
  const classes = [/[a-z]/, /[A-Z]/, /\d/, /[^A-Za-z0-9]/].filter((r) => r.test(pw)).length;
  if (classes >= 3) pts++;
  if (classes === 4 && pw.length >= 10) pts++;
  if (COMMON.has(pw.toLowerCase()) || /^(.)\1+$/.test(pw)) pts = 0;
  const score = Math.max(0, Math.min(4, pts - (pw.length < 8 ? 1 : 0))) as Strength["score"];
  return { score, label: (["Too weak", "Weak", "Fair", "Good", "Strong"] as const)[score] };
}

/** Returns an error message or null when the password satisfies the policy. */
export function validatePasswordPolicy(pw: string, minLength: number): string | null {
  if (pw.length < minLength) return `Use at least ${minLength} characters.`;
  if (new TextEncoder().encode(pw).length > MAX_PASSWORD_BYTES) return `Use at most ${MAX_PASSWORD_BYTES} bytes.`;
  if (COMMON.has(pw.toLowerCase()) || /^(.)\1+$/.test(pw)) return "That password is too common.";
  return null;
}
