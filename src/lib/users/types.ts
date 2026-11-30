// Shared (client-safe) types for user/role/profile server actions.
export type FormState =
  | {
      ok?: boolean;
      error?: string;
      message?: string;
      fieldErrors?: Record<string, string>;
      /** One-time secret (temporary password) shown once in the UI; never stored or logged. */
      secret?: string;
      /** Email awaiting OTP confirmation (change-email flow). */
      pendingEmail?: string;
    }
  | undefined;
