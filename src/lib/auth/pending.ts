import { cookies } from "next/headers";

// Carries the in-progress email between signup and verify-email without putting it in a URL.
const NAME = "auth_pending_email";

export async function setPendingEmail(email: string) {
  (await cookies()).set(NAME, email.toLowerCase(), {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/account",
    maxAge: 15 * 60,
  });
}

export async function getPendingEmail(): Promise<string | null> {
  const v = (await cookies()).get(NAME)?.value;
  return v && v.length <= 254 && v.includes("@") ? v : null;
}

export async function clearPendingEmail() {
  (await cookies()).delete({ name: NAME, path: "/account" });
}
