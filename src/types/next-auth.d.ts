import type { DefaultSession } from "next-auth";

declare module "next-auth" {
  interface Session {
    user: {
      id: string;
      /** Primary role name. */
      role: string;
      /** All effective roles (primary + extra). */
      roles: string[];
      permissions: string[];
    } & DefaultSession["user"];
  }
}

declare module "@auth/core/jwt" {
  interface JWT {
    role?: string;
    roles?: string[];
    permissions?: string[];
    checkedAt?: number;
    /** ms epoch when this login happened; compared with User.passwordChangedAt. */
    issuedAt?: number;
    lastLoginTouched?: number;
  }
}
