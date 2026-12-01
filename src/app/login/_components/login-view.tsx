import Link from "next/link";
import { redirect } from "next/navigation";
import { auth } from "@/auth";
import { Alert } from "@/components/ui";
import { getPublicAuthSettings } from "@/lib/auth/settings";
import { isMailConfigured } from "@/lib/mail";
import { AUTH_ERROR_MESSAGES } from "@/lib/auth/policy";
import { safeNextPath } from "@/lib/auth/redirect";
import { LoginPanel } from "./login-panel";
import { SocialButtons } from "./social-buttons";

type SP = Promise<{ error?: string | string[]; next?: string | string[]; verified?: string | string[]; reset?: string | string[]; setup?: string | string[] }>;
const first = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v);

/** Request-time part of /login (customer) and /admin-login (staff) (render inside <Suspense>). */
export async function LoginView({ portal, searchParams }: { portal: "staff" | "customer"; searchParams: SP }) {
  const sp = await searchParams;
  const session = await auth();
  if (session?.user) redirect(session.user.role === "CUSTOMER" && session.user.roles.length <= 1 ? "/account" : "/admin");

  const [settings, mail] = await Promise.all([getPublicAuthSettings(), isMailConfigured()]);
  const methods = portal === "staff" ? settings.staffMethods : settings.customerMethods;
  const passwordOn = portal === "staff" ? true : methods.password; // staff password is the always-on break-glass method
  const rawNext = first(sp.next);
  const next = rawNext ? safeNextPath(rawNext, "") || undefined : undefined;
  const err = first(sp.error);
  const errorText = err ? (AUTH_ERROR_MESSAGES[err] ?? "Sign-in failed. Please try again.") : null;

  return (
    <>
      {errorText && (
        <Alert tone="danger" className="mb-5">
          {errorText}
        </Alert>
      )}
      {first(sp.reset) && (
        <Alert tone="success" className="mb-5">
          Your password was updated. Sign in with your new password.
        </Alert>
      )}
      {first(sp.setup) && portal === "staff" && (
        <Alert tone="success" className="mb-5">
          Your store is set up. Sign in with the admin account you just created.
        </Alert>
      )}
      {first(sp.verified) && (
        <Alert tone="success" className="mb-5">
          Email verified. You can sign in now.
        </Alert>
      )}
      <LoginPanel portal={portal} password={passwordOn} emailOtp={methods.emailOtp && mail} next={next} />
      <SocialButtons google={settings.googleEnabled && methods.google} meta={settings.metaEnabled && methods.meta} portal={portal} next={next} />
      {portal === "customer" && settings.allowCustomerSignup && (
        <p className="mt-6 text-center text-sm text-muted">
          New here?{" "}
          <Link href="/signup" className="font-medium text-accent hover:underline">
            Create an account
          </Link>
        </p>
      )}
    </>
  );
}
