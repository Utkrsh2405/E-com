import NextAuth, { CredentialsSignin } from "next-auth";
import type { NextAuthConfig } from "next-auth";
import Credentials from "next-auth/providers/credentials";
import Google from "next-auth/providers/google";
import Facebook from "next-auth/providers/facebook";
import bcrypt from "bcryptjs";
import { z } from "zod";
import { connection } from "next/server";
import { cache } from "react";
import { db } from "@/lib/db";
import { clientIp, limitBy } from "@/lib/rate-limit";
import { getAuthSettings } from "@/lib/auth/settings";
import { getEffectivePermissions } from "@/lib/auth/permissions";
import { isStaffRoles } from "@/lib/auth/permissions-core";
import { isMethodAllowed } from "@/lib/auth/policy";
import { resolveSocialSignIn } from "@/lib/auth/accounts";
import { verifyOtp } from "@/lib/auth/otp";
import { errorRedirect } from "@/lib/auth/portal";

// Compared against when the account is missing/inactive so response time does not reveal valid emails.
const DUMMY_HASH = "$2b$12$jsLZlEpeVSPbxDrDPLnLCur5hWFnCSvUp5KRSFXnCVjVuQGPdJ7gy";
// Re-read role/isActive/permissions from the DB at most this often so deactivation/demotion takes effect quickly.
const REVALIDATE_MS = 60_000;
const LAST_LOGIN_THROTTLE_MS = 5 * 60_000;

const pwCreds = z.object({ email: z.string().email().max(254), password: z.string().min(1).max(200) });
const otpCreds = z.object({ email: z.string().email().max(254), code: z.string().regex(/^\d{6}$/) });

/** Thrown after a correct password when a customer must verify their email first. */
class EmailNotVerified extends CredentialsSignin {
  code = "email_not_verified";
}

const userInclude = { role: { select: { name: true } }, extraRoles: { select: { role: { select: { name: true } } } } } as const;
const staffOf = (u: { role: { name: string }; extraRoles: { role: { name: string } }[] }) =>
  isStaffRoles([u.role.name, ...u.extraRoles.map((e) => e.role.name)]);

const fail = (userId: string | null, method: string, ip: string) =>
  db.auditLog.create({ data: { userId, action: "auth.login_failed", metadata: { ip, method } } }).catch(() => {});

async function buildConfig(): Promise<NextAuthConfig> {
  const settings = await getAuthSettings();

  const providers: NextAuthConfig["providers"] = [
    Credentials({
      id: "credentials",
      name: "Password",
      credentials: { email: {}, password: {} },
      async authorize(raw, request) {
        const parsed = pwCreds.safeParse(raw);
        if (!parsed.success) return null;
        const email = parsed.data.email.toLowerCase();
        // Throttle before any DB/bcrypt work (per IP and per account).
        const ip = clientIp(request.headers);
        if (!(await limitBy("login:ip", ip, 20, 600)) || !(await limitBy("login:email-ip", `${email}|${ip}`, 8, 600)) || !(await limitBy("login:email", email, 60, 600))) return null;
        const user = await db.user.findUnique({ where: { email }, include: userInclude });
        const ok = await bcrypt.compare(parsed.data.password, user?.passwordHash ?? DUMMY_HASH);
        if (!user?.passwordHash || !user.isActive || !ok) {
          await fail(user?.id ?? null, "password", ip);
          return null;
        }
        const staff = staffOf(user);
        if (!isMethodAllowed(settings, staff, "password", email)) {
          await fail(user.id, "password_disabled", ip);
          return null;
        }
        if (!staff && settings.requireEmailVerification && !user.emailVerifiedAt) throw new EmailNotVerified();
        return { id: user.id, email: user.email, name: user.name, image: user.image };
      },
    }),
    Credentials({
      id: "otp",
      name: "Email code",
      credentials: { email: {}, code: {} },
      async authorize(raw, request) {
        const parsed = otpCreds.safeParse(raw);
        if (!parsed.success) return null;
        const email = parsed.data.email.toLowerCase();
        const ip = clientIp(request.headers);
        // verifyOtp throttles per IP/email and burns an attempt; it runs for unknown emails too (no row -> false).
        const ok = await verifyOtp(email, "LOGIN", parsed.data.code, { ip });
        const user = await db.user.findUnique({ where: { email }, include: userInclude });
        if (!ok || !user?.isActive || !isMethodAllowed(settings, staffOf(user), "emailOtp", email)) {
          if (!ok) await fail(user?.id ?? null, "otp", ip);
          return null;
        }
        // Possessing the code proves ownership of the mailbox.
        if (!user.emailVerifiedAt) await db.user.update({ where: { id: user.id }, data: { emailVerifiedAt: new Date() } });
        return { id: user.id, email: user.email, name: user.name, image: user.image };
      },
    }),
  ];
  if (settings.google) providers.push(Google({ clientId: settings.google.clientId, clientSecret: settings.google.clientSecret }));
  if (settings.facebook) providers.push(Facebook({ clientId: settings.facebook.appId, clientSecret: settings.facebook.appSecret }));

  return {
    session: { strategy: "jwt", maxAge: 60 * 60 * 8 },
    // Customer portal is the default for Auth.js-initiated redirects; staff failures are routed to /admin-login by errorRedirect().
    pages: { signIn: "/login", error: "/login" },
    providers,
    callbacks: {
      async signIn({ account, profile, user }) {
        if (!account || (account.provider !== "google" && account.provider !== "facebook")) return true;
        const p = (profile ?? {}) as Record<string, unknown>;
        const res = await resolveSocialSignIn({
          provider: account.provider,
          providerAccountId: String(account.providerAccountId ?? ""),
          email: typeof user.email === "string" ? user.email : null,
          // Only Google reports a trustworthy verification flag; Meta emails are never treated as verified.
          emailVerified: account.provider === "google" && p.email_verified === true,
          name: user.name ?? null,
          image: user.image ?? null,
          settings,
        });
        if (res.ok) return true;
        return errorRedirect(res.staff, res.code);
      },
      // Inject roles + permissions into the JWT so every check is DB-free.
      async jwt({ token, user, account }) {
        const now = Date.now();
        let fresh = false;
        if (account && (account.provider === "google" || account.provider === "facebook")) {
          const link = await db.authAccount.findUnique({
            where: { provider_providerAccountId: { provider: account.provider, providerAccountId: account.providerAccountId } },
            select: { userId: true },
          });
          if (!link) return null;
          token.sub = link.userId;
          fresh = true;
        } else if (user?.id) {
          token.sub = user.id;
          fresh = true;
        }
        if (!token.sub) return null;
        if (fresh) token.issuedAt = now;

        if (fresh || !token.roles || !token.checkedAt || now - token.checkedAt > REVALIDATE_MS) {
          // Throttled re-validation: deactivated/deleted users and users whose password changed lose the session.
          const u = await db.user.findUnique({
            where: { id: token.sub },
            select: { isActive: true, name: true, image: true, passwordChangedAt: true, lastLoginAt: true, role: { select: { name: true } } },
          });
          if (!u?.isActive) return null;
          if (!fresh && u.passwordChangedAt && u.passwordChangedAt.getTime() > (token.issuedAt ?? 0)) return null;
          const eff = await getEffectivePermissions(token.sub);
          token.role = u.role.name;
          token.roles = eff.roles;
          token.permissions = eff.permissions;
          token.name = u.name;
          token.picture = u.image;
          token.checkedAt = now;
          if (fresh && (!u.lastLoginAt || now - u.lastLoginAt.getTime() > LAST_LOGIN_THROTTLE_MS)) {
            await db.user.update({ where: { id: token.sub }, data: { lastLoginAt: new Date(now) } }).catch(() => {});
          }
        }
        return token;
      },
      session({ session, token }) {
        session.user.id = token.sub as string;
        session.user.role = (token.role as string) ?? "CUSTOMER";
        session.user.roles = (token.roles as string[]) ?? [];
        session.user.permissions = (token.permissions as string[]) ?? [];
        session.user.image = (token.picture as string | null) ?? null;
        if (token.name !== undefined) session.user.name = token.name as string | null;
        return session;
      },
    },
  };
}

export const { handlers, auth: rawAuth, signIn, signOut } = NextAuth(async () => ({ ...(await buildConfig()), trustHost: !!(process.env.VERCEL || process.env.AUTH_TRUST_HOST) || undefined }));

/**
 * Zero-arg session read for Server Components, Server Actions and Route Handlers.
 * Auth.js draws random values internally; with cacheComponents that must happen at request time,
 * so opt into it explicitly before delegating (otherwise dev warns and `next build` fails).
 */
async function authUncached() {
  await connection();
  return rawAuth();
}

/** Memoized per request (React cache): layout + page + requirePermission share one session decode. */
export const auth = cache(authUncached);
