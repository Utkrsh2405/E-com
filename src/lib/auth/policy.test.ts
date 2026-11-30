import test from "node:test";
import assert from "node:assert/strict";
import { DEFAULT_AUTH_SETTINGS, type AuthMethodSettings } from "./settings-types";
import { decideSocialSignIn, isMethodAllowed, safeHttpsImage, staffDomainAllowed, type SocialUser } from "./policy";
import { mergeRolePermissions } from "./permissions-core";
import { validatePasswordPolicy, passwordStrength } from "./password";

const S: AuthMethodSettings = {
  ...DEFAULT_AUTH_SETTINGS,
  customerMethods: { password: true, emailOtp: true, google: true, meta: true },
  staffMethods: { password: true, emailOtp: true, google: true, meta: false },
};
const cust: SocialUser = { id: "c1", email: "c@x.com", isActive: true, isStaff: false };
const staff: SocialUser = { id: "s1", email: "s@acme.com", isActive: true, isStaff: true };
const base = { provider: "google" as const, email: "c@x.com", emailVerified: true, accountUser: null, emailUser: null, settings: S };

test("linked account signs in when active, denied when disabled or method off", () => {
  assert.deepEqual(decideSocialSignIn({ ...base, accountUser: cust }), { action: "signin", userId: "c1" });
  assert.deepEqual(decideSocialSignIn({ ...base, accountUser: { ...cust, isActive: false } }), { action: "deny", code: "disabled" });
  const off = { ...S, customerMethods: { ...S.customerMethods, google: false } };
  assert.deepEqual(decideSocialSignIn({ ...base, accountUser: cust, settings: off }), { action: "deny", code: "method_disabled" });
});

test("google links existing user only if verified and policy allows", () => {
  assert.deepEqual(decideSocialSignIn({ ...base, emailUser: cust }), { action: "link", userId: "c1" });
  assert.deepEqual(decideSocialSignIn({ ...base, emailUser: cust, emailVerified: false }), { action: "deny", code: "unverified" });
  assert.deepEqual(decideSocialSignIn({ ...base, emailUser: staff, email: staff.email }), { action: "link", userId: "s1" });
  const dom = { ...S, allowedStaffEmailDomains: ["other.com"] };
  assert.deepEqual(decideSocialSignIn({ ...base, emailUser: staff, email: staff.email, settings: dom }), { action: "deny", code: "method_disabled" });
  const noStaff = { ...S, staffMethods: { ...S.staffMethods, google: false } };
  assert.deepEqual(decideSocialSignIn({ ...base, emailUser: staff, settings: noStaff }), { action: "deny", code: "method_disabled" });
});

test("meta never auto-links by email, even when reported verified", () => {
  const d = decideSocialSignIn({ ...base, provider: "facebook", emailUser: cust, emailVerified: true });
  assert.deepEqual(d, { action: "deny", code: "meta_existing" });
  assert.deepEqual(decideSocialSignIn({ ...base, provider: "facebook", emailUser: staff }), { action: "deny", code: "meta_existing" });
});

test("new social users are created only as customers when signup and method allow", () => {
  assert.deepEqual(decideSocialSignIn(base), { action: "create" });
  assert.deepEqual(decideSocialSignIn({ ...base, settings: { ...S, allowCustomerSignup: false } }), { action: "deny", code: "signup_closed" });
  assert.deepEqual(decideSocialSignIn({ ...base, emailVerified: false }), { action: "deny", code: "unverified" });
  assert.deepEqual(decideSocialSignIn({ ...base, email: null }), { action: "deny", code: "no_email" });
  const fb = { ...base, provider: "facebook" as const, emailVerified: false };
  assert.deepEqual(decideSocialSignIn(fb), { action: "create" });
  assert.deepEqual(decideSocialSignIn({ ...fb, settings: { ...S, requireEmailVerification: true } }), { action: "deny", code: "verify_required" });
  assert.deepEqual(decideSocialSignIn({ ...fb, settings: { ...S, customerMethods: { ...S.customerMethods, meta: false } } }), { action: "deny", code: "method_disabled" });
});

test("isMethodAllowed: staff password is break-glass, others follow settings", () => {
  const closed = { ...S, staffMethods: { password: true as const, emailOtp: false, google: false, meta: false } };
  assert.ok(isMethodAllowed(closed, true, "password", "a@b.com"));
  assert.ok(!isMethodAllowed(closed, true, "emailOtp", "a@b.com"));
  assert.ok(isMethodAllowed(S, true, "emailOtp", "a@b.com"));
  assert.ok(!isMethodAllowed({ ...S, allowedStaffEmailDomains: ["acme.com"] }, true, "emailOtp", "a@b.com"));
  assert.ok(isMethodAllowed({ ...S, allowedStaffEmailDomains: ["acme.com"] }, true, "emailOtp", "a@ACME.com"));
  assert.ok(!isMethodAllowed({ ...S, customerMethods: { ...S.customerMethods, password: false } }, false, "password", "a@b.com"));
  assert.ok(staffDomainAllowed("a@b.com", []));
});

test("safeHttpsImage only accepts https URLs", () => {
  assert.equal(safeHttpsImage("https://lh3.googleusercontent.com/a/x"), "https://lh3.googleusercontent.com/a/x");
  for (const bad of ["http://x.com/a.png", "javascript:alert(1)", "data:image/png;base64,AA", "https://u:p@x.com/a", "//x.com/a", "", 5, null]) {
    assert.equal(safeHttpsImage(bad), null);
  }
});

test("mergeRolePermissions unions built-in code map, DB rows and custom roles", () => {
  const r = mergeRolePermissions([
    { name: "SUPPORT", dbPermissions: ["reports:read"] },
    { name: "CUSTOM_X", dbPermissions: ["products:write", "bogus:perm"] },
  ]);
  assert.deepEqual(r.roles, ["CUSTOM_X", "SUPPORT"]);
  for (const p of ["orders:read", "orders:write", "customers:read", "reports:read", "products:write"]) assert.ok(r.permissions.includes(p), p);
  assert.ok(!r.permissions.includes("bogus:perm"));
  assert.ok(!r.permissions.includes("users:manage"));
  assert.deepEqual(mergeRolePermissions([{ name: "CUSTOM_X", dbPermissions: [] }]).permissions, []);
  assert.ok(mergeRolePermissions([{ name: "SUPER_ADMIN", dbPermissions: [] }]).permissions.includes("users:manage"));
});

test("password policy and strength", () => {
  assert.ok(validatePasswordPolicy("short1", 10));
  assert.ok(validatePasswordPolicy("onlyletterslong", 10));
  assert.equal(validatePasswordPolicy("longenough123", 10), null);
  assert.ok(validatePasswordPolicy("a1".repeat(70), 10));
  assert.equal(passwordStrength("").score, 0);
  assert.ok(passwordStrength("Tr0ub4dor&3-horse-battery").score >= 3);
  assert.ok(passwordStrength("aaaaaaaaaaaa", 10).score <= 1);
});
