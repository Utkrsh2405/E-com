// Client-safe password policy + strength helpers (no node imports).

export function validatePasswordPolicy(password: string, minLength: number): string | null {
  if (password.length < minLength) return `Use at least ${minLength} characters.`;
  if (password.length > 128) return "Use at most 128 characters.";
  if (!/[a-z]/i.test(password) || !/[0-9]/.test(password)) return "Include at least one letter and one number.";
  return null;
}

export type Strength = { score: 0 | 1 | 2 | 3 | 4; label: string };

/** Rough meter for UI feedback only; the policy check above is what is enforced. */
export function passwordStrength(password: string, minLength = 10): Strength {
  if (!password) return { score: 0, label: "Enter a password" };
  let pts = 0;
  if (password.length >= minLength) pts++;
  if (password.length >= minLength + 6) pts++;
  if (/[a-z]/.test(password) && /[A-Z]/.test(password)) pts++;
  if (/[0-9]/.test(password) && /[^A-Za-z0-9]/.test(password)) pts++;
  if (/^(.)\1+$/.test(password) || /^(password|12345678|qwerty)/i.test(password)) pts = Math.min(pts, 1);
  if (password.length < minLength) pts = Math.min(pts, 1);
  const score = Math.max(0, Math.min(4, pts)) as 0 | 1 | 2 | 3 | 4;
  return { score, label: ["Too weak", "Weak", "Fair", "Good", "Strong"][score] };
}
