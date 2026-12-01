import test from "node:test";
import assert from "node:assert/strict";
import { visibilityReason } from "./visibility";

test("social: every combination", () => {
  for (const credentialsSaved of [true, false])
    for (const providerActive of [true, false])
      for (const methodOn of [true, false])
        for (const portal of ["customer", "staff"] as const)
          for (const mailConfigured of [true, false]) {
            const r = visibilityReason({ credentialsSaved, providerActive, methodOn, portal, mailConfigured });
            const expectVisible = methodOn && credentialsSaved && providerActive;
            assert.equal(r.visible, expectVisible);
            if (!methodOn) assert.equal(r.code, "off");
            else if (!credentialsSaved) assert.equal(r.code, "no_credentials");
            else if (!providerActive) assert.equal(r.code, "provider_off");
            else assert.equal(r.code, "visible");
            assert.ok(r.text.includes(portal === "customer" ? "/login" : "/admin-login") || r.code === "no_credentials" || r.code === "provider_off");
          }
});

test("social messages", () => {
  const b = { credentialsSaved: false, providerActive: false, methodOn: true, portal: "customer" as const, mailConfigured: true };
  const r = visibilityReason(b);
  assert.equal(r.tone, "danger");
  assert.match(r.text, /add your Client ID and secret/);
  assert.equal(visibilityReason({ ...b, credentialsSaved: true, providerActive: true }).tone, "success");
  assert.equal(visibilityReason({ ...b, methodOn: false }).tone, "muted");
});

test("emailOtp depends on mail, not credentials", () => {
  const b = { credentialsSaved: false, providerActive: false, methodOn: true, portal: "staff" as const, mailConfigured: true, method: "emailOtp" as const };
  assert.equal(visibilityReason(b).visible, true);
  assert.equal(visibilityReason({ ...b, mailConfigured: false }).code, "no_mail");
  assert.equal(visibilityReason({ ...b, methodOn: false }).code, "off");
});
