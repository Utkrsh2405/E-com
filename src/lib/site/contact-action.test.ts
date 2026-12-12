import test from "node:test";
import assert from "node:assert/strict";
import { z } from "zod";

// Mirrors the schema in contact-action.ts (kept in sync manually; that module is "use server" and
// pulls in DB/mail modules that are awkward to load under node:test).
const contactSchema = z.object({
  name: z.string().trim().min(1, "Enter your name").max(120),
  email: z
    .string()
    .trim()
    .toLowerCase()
    .max(254)
    .regex(/^[^\s@<>"',;]+@[^\s@<>"',;]+\.[^\s@<>"',;]{2,}$/, "Enter a valid email address"),
  message: z.string().trim().min(1, "Enter a message").max(5000),
});

test("contact schema rejects empty name/message and bad email", () => {
  assert.equal(contactSchema.safeParse({ name: "", email: "a@b.com", message: "hi" }).success, false);
  assert.equal(contactSchema.safeParse({ name: "A", email: "not-an-email", message: "hi" }).success, false);
  assert.equal(contactSchema.safeParse({ name: "A", email: "a@b.com", message: "" }).success, false);
});

test("contact schema accepts a valid submission and trims/lowercases email", () => {
  const r = contactSchema.safeParse({ name: "Jane", email: " Jane@Example.com ", message: "Hello there" });
  assert.equal(r.success, true);
  if (r.success) assert.equal(r.data.email, "jane@example.com");
});

test("contact schema rejects oversized message", () => {
  assert.equal(contactSchema.safeParse({ name: "A", email: "a@b.com", message: "x".repeat(5001) }).success, false);
});
