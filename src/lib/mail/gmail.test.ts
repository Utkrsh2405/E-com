import assert from "node:assert/strict";
import { test } from "node:test";
import { gmailSmtp } from "./smtp";

test("gmail preset uses Google's SMTP host with STARTTLS and strips spaces from the app password", () => {
  assert.deepEqual(gmailSmtp("shop@gmail.com", "abcd efgh ijkl mnop", "Shop"), {
    host: "smtp.gmail.com",
    port: 587,
    secure: "starttls",
    username: "shop@gmail.com",
    password: "abcdefghijklmnop",
    fromEmail: "shop@gmail.com",
    fromName: "Shop",
  });
});

test("gmail preset is not usable without an app password", () => {
  assert.equal(gmailSmtp("shop@gmail.com", "   ", "Shop"), null);
});
