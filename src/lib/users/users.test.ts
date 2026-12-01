import { test } from "node:test";
import assert from "node:assert/strict";
import {
  checkCanManageTarget, checkRoleAssignment, checkRolePermissionGrant, checkRoleSetAssignment,
  lastSuperAdminViolation, validateRoleName,
} from "./guards";
import { groupPermissions, PERMISSION_GROUPS } from "./permission-groups";
import { PERMISSIONS } from "../rbac";
import { passwordStrength, validatePasswordPolicy } from "./password";
import { generateTempPassword } from "./temp-password";
import { avatarKeyFromUrl, initials, newAvatarKey, safeAvatarSrc, sniffImageType } from "./avatar";
import { customerLookupWhere, ownedOrderWhere } from "./customer-scope";

const manager = { roles: ["STORE_MANAGER"], permissions: ["products:read", "products:write", "orders:read", "users:manage"] };
const support = { roles: ["SUPPORT"], permissions: ["orders:read", "orders:write"] };
const sup = { roles: ["SUPER_ADMIN"], permissions: [...PERMISSIONS] };

test("escalation: non-super cannot assign SUPER_ADMIN or sensitive roles", () => {
  assert.equal(checkRoleAssignment(manager, { name: "SUPER_ADMIN", permissions: [...PERMISSIONS] }).ok, false);
  assert.equal(checkRoleAssignment(manager, { name: "DEV", permissions: ["files:edit"] }).ok, false);
  assert.equal(checkRoleAssignment(manager, { name: "X", permissions: ["pages:code"] }).ok, false);
  assert.equal(checkRoleAssignment(manager, { name: "ADM", permissions: ["users:manage"] }).ok, false);
  assert.equal(checkRoleAssignment(manager, { name: "INT", permissions: ["integrations:manage"] }).ok, false);
});

test("escalation: subset rule for non-super", () => {
  assert.equal(checkRoleAssignment(manager, { name: "A", permissions: ["products:read"] }).ok, true);
  assert.equal(checkRoleAssignment(manager, { name: "B", permissions: ["orders:refund"] }).ok, false);
  assert.equal(checkRoleAssignment(manager, { name: "CUSTOMER", permissions: [] }).ok, true);
  assert.equal(checkRoleSetAssignment(manager, [{ name: "A", permissions: ["products:read"] }, { name: "B", permissions: ["orders:refund"] }]).ok, false);
});

test("escalation: super admin may assign anything", () => {
  assert.equal(checkRoleAssignment(sup, { name: "SUPER_ADMIN", permissions: [...PERMISSIONS] }).ok, true);
});

test("manage-target: non-super cannot manage super admins or higher-privileged users", () => {
  assert.equal(checkCanManageTarget(manager, sup).ok, false);
  assert.equal(checkCanManageTarget(manager, { roles: ["X"], permissions: ["users:manage"] }).ok, false);
  assert.equal(checkCanManageTarget(manager, { roles: ["X"], permissions: ["orders:refund"] }).ok, false);
  assert.equal(checkCanManageTarget(manager, support).ok, false); // orders:write not held by manager
  assert.equal(checkCanManageTarget(manager, { roles: ["A"], permissions: ["orders:read"] }).ok, true);
  assert.equal(checkCanManageTarget(sup, manager).ok, true);
});

test("role grant: editor must hold every permission, sensitive only for super", () => {
  assert.equal(checkRolePermissionGrant(manager, ["products:read"]).ok, true);
  assert.equal(checkRolePermissionGrant(manager, ["products:read", "orders:refund"]).ok, false);
  assert.equal(checkRolePermissionGrant(manager, ["users:manage"]).ok, false);
  assert.equal(checkRolePermissionGrant(sup, ["files:edit", "users:manage"]).ok, true);
});

test("last super admin guard", () => {
  assert.equal(lastSuperAdminViolation({ targetIsActiveSuper: true, targetStaysActiveSuper: false, otherActiveSuperCount: 0 }), true);
  assert.equal(lastSuperAdminViolation({ targetIsActiveSuper: true, targetStaysActiveSuper: false, otherActiveSuperCount: 1 }), false);
  assert.equal(lastSuperAdminViolation({ targetIsActiveSuper: true, targetStaysActiveSuper: true, otherActiveSuperCount: 0 }), false);
  assert.equal(lastSuperAdminViolation({ targetIsActiveSuper: false, targetStaysActiveSuper: false, otherActiveSuperCount: 0 }), false);
});

test("role names", () => {
  assert.equal(validateRoleName("Warehouse Lead", ["SUPPORT"]), null);
  assert.ok(validateRoleName("ab", []));
  assert.ok(validateRoleName("support", ["SUPPORT"]));
  assert.ok(validateRoleName("<script>", []));
});

test("permission grouping covers every permission exactly once", () => {
  const all = PERMISSION_GROUPS.flatMap((g) => [...g.keys]);
  assert.deepEqual([...all].sort(), [...PERMISSIONS].sort());
  assert.equal(new Set(all).size, all.length);
  const g = groupPermissions(["orders:read", "products:read", "weird:perm"]);
  assert.deepEqual(g.map((x) => x.id), ["catalog", "orders", "other"]);
});

test("password strength and policy", () => {
  assert.equal(passwordStrength("").score, 0);
  assert.equal(passwordStrength("password").score, 0);
  assert.ok(passwordStrength("Tr0ub4dor&3xyz!Long").score >= 3);
  assert.ok(validatePasswordPolicy("short", 10));
  assert.ok(validatePasswordPolicy("aaaaaaaaaaaa", 10));
  assert.ok(validatePasswordPolicy("x".repeat(80) + "A1!", 10));
  assert.equal(validatePasswordPolicy("Correct-Horse-9", 10), null);
});

test("temp password is strong and random", () => {
  const a = generateTempPassword();
  assert.equal(a.length, 16);
  assert.ok(/[A-Z]/.test(a) && /[a-z]/.test(a) && /\d/.test(a) && /[^A-Za-z0-9]/.test(a));
  assert.notEqual(a, generateTempPassword());
});

test("avatar magic bytes", () => {
  assert.equal(sniffImageType(Uint8Array.from([0xff, 0xd8, 0xff, 0xe0]))?.ext, "jpg");
  assert.equal(sniffImageType(Uint8Array.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0]))?.ext, "png");
  const webp = new TextEncoder().encode("RIFF\0\0\0\0WEBPVP8 ");
  assert.equal(sniffImageType(webp)?.ext, "webp");
  assert.equal(sniffImageType(new TextEncoder().encode("<svg onload=alert(1)>")), null);
  assert.equal(sniffImageType(new TextEncoder().encode("GIF89a......")), null);
});

test("avatar keys only resolve for their owner", () => {
  const key = newAvatarKey("user_1", "png");
  assert.match(key, /^avatars\/user_1-[a-f0-9]{16}\.png$/);
  assert.equal(avatarKeyFromUrl(`/uploads/${key}`, "user_1"), key);
  assert.equal(avatarKeyFromUrl(`/uploads/${key}`, "user_2"), null);
  assert.equal(avatarKeyFromUrl("/uploads/avatars/../../etc/passwd", "user_1"), null);
  assert.equal(avatarKeyFromUrl("https://lh3.googleusercontent.com/a/abc", "user_1"), null);
  assert.throws(() => newAvatarKey("../x", "png"));
});

test("safe avatar src", () => {
  assert.equal(safeAvatarSrc("/uploads/avatars/a.png"), "/uploads/avatars/a.png");
  assert.equal(safeAvatarSrc("https://x.test/a.png"), "https://x.test/a.png");
  assert.equal(safeAvatarSrc("javascript:alert(1)"), null);
  assert.equal(safeAvatarSrc("//evil.test/a.png"), null);
  assert.equal(safeAvatarSrc("data:image/svg+xml,<svg/>"), null);
  assert.equal(initials("Ada Lovelace", "a@b.c"), "AL");
  assert.equal(initials(null, "bob@x.y"), "B");
});

test("IDOR: customer lookup and order scope", () => {
  const unverified = customerLookupWhere({ id: "u1", email: "Victim@x.com", emailVerified: false });
  assert.deepEqual(unverified, { OR: [{ userId: "u1" }] });
  const verified = customerLookupWhere({ id: "u1", email: "Me@X.com", emailVerified: true });
  assert.deepEqual(verified, { OR: [{ userId: "u1" }, { email: "me@x.com" }] });
  assert.deepEqual(ownedOrderWhere("c1", "o9"), { id: "o9", customerId: "c1" });
  assert.deepEqual(ownedOrderWhere("c1"), { customerId: "c1" });
  assert.throws(() => ownedOrderWhere(null, "o9"));
  assert.throws(() => ownedOrderWhere("", "o9"));
});
