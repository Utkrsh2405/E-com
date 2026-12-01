import { test } from "node:test";
import assert from "node:assert/strict";
import { CUSTOMER_LOGIN, STAFF_LOGIN, backToSignIn, errorRedirect, loginPathFor, parsePortal, portalAdmits, portalQuery, socialRedirectTarget } from "./portal";
import { safeNextPath } from "./redirect";

test("portal mapping", () => {
  assert.equal(loginPathFor("staff"), STAFF_LOGIN);
  assert.equal(loginPathFor("customer"), CUSTOMER_LOGIN);
  assert.equal(parsePortal("staff"), "staff");
  assert.equal(parsePortal("admin"), "customer");
  assert.equal(parsePortal(undefined), "customer");
});

test("error redirects follow the account type", () => {
  assert.equal(errorRedirect(true, "disabled"), "/admin-login?error=disabled");
  assert.equal(errorRedirect(false, "signup_closed"), "/login?error=signup_closed");
  assert.equal(errorRedirect(false, "a&b"), "/login?error=a%26b");
});

test("back-to-sign-in and portal query", () => {
  assert.equal(backToSignIn("staff"), "/admin-login");
  assert.equal(backToSignIn(undefined, "reset=1"), "/login?reset=1");
  assert.equal(backToSignIn("staff", "reset=1"), "/admin-login?reset=1");
  assert.equal(portalQuery("staff"), "?portal=staff");
  assert.equal(portalQuery("customer"), "");
});

test("staff portal admits only staff; customer portal admits all", () => {
  assert.equal(portalAdmits("staff", false), false);
  assert.equal(portalAdmits("staff", true), true);
  assert.equal(portalAdmits("customer", false), true);
  assert.equal(portalAdmits("customer", true), true);
});

test("social redirect target", () => {
  assert.equal(socialRedirectTarget("customer", "/account"), "/account");
  assert.equal(socialRedirectTarget("staff", "/admin/x?a=1"), "/admin-login/finish?next=%2Fadmin%2Fx%3Fa%3D1");
});

test("safeNextPath still blocks open redirects and auth pages", () => {
  for (const bad of ["//evil.com", "/" + String.fromCharCode(92) + "evil.com", "https://evil.com", "javascript:alert(1)", "/login", "/signup", "/admin-login", "/admin-login?x=1", "/account/login", "/account/signup", "/api/auth/signout"]) {
    assert.equal(safeNextPath(bad, "/f"), "/f", bad);
  }
  assert.equal(safeNextPath("/account/orders", "/f"), "/account/orders");
  assert.equal(safeNextPath("/loginx", "/f"), "/loginx");
});
