// Pure helpers for the two sign-in portals (no db / framework imports; unit-testable).
//   customer -> /login (+ /signup)      staff -> /admin-login (no sign-up, ever)

export type Portal = "staff" | "customer";

export const CUSTOMER_LOGIN = "/login";
export const CUSTOMER_SIGNUP = "/signup";
export const STAFF_LOGIN = "/admin-login";
export const GENERIC_SIGNIN_ERROR = "Sign in failed. Check your email and password.";

export const parsePortal = (v: unknown): Portal => (v === "staff" ? "staff" : "customer");
export const loginPathFor = (portal: Portal): string => (portal === "staff" ? STAFF_LOGIN : CUSTOMER_LOGIN);

/** Where a failed sign-in (Auth.js signIn callback, social errors) is sent. */
export function errorRedirect(staff: boolean, code: string): string {
  return `${loginPathFor(staff ? "staff" : "customer")}?error=${encodeURIComponent(code)}`;
}

/** "Back to sign in" target for the shared forgot-password / verify-email pages. */
export function backToSignIn(portal: unknown, extra?: string): string {
  const base = loginPathFor(parsePortal(portal));
  return extra ? `${base}?${extra}` : base;
}

/** Query suffix that keeps the staff portal across the shared reset pages. */
export const portalQuery = (portal: Portal): string => (portal === "staff" ? "?portal=staff" : "");

/** Staff portal admits staff only; the customer portal admits everyone (staff are routed to /admin afterwards). */
export function portalAdmits(portal: Portal, isStaff: boolean): boolean {
  return portal === "customer" || isStaff;
}

/** Where a social sign-in finishes: staff portal goes through a server check that rejects non-staff. */
export function socialRedirectTarget(portal: Portal, next: string): string {
  return portal === "staff" ? `/admin-login/finish?next=${encodeURIComponent(next)}` : next;
}
