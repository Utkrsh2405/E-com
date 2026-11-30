import { socialLogin } from "../actions";

function Logo({ provider }: { provider: "google" | "facebook" }) {
  return provider === "google" ? (
    <svg viewBox="0 0 24 24" className="h-5 w-5" aria-hidden="true">
      <path fill="#4285F4" d="M22.5 12.27c0-.79-.07-1.54-.2-2.27H12v4.3h5.9a5.05 5.05 0 0 1-2.19 3.31v2.75h3.54c2.07-1.91 3.25-4.72 3.25-8.09Z" />
      <path fill="#34A853" d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.54-2.75c-.98.66-2.24 1.05-3.74 1.05-2.87 0-5.3-1.94-6.17-4.55H2.17v2.84A11 11 0 0 0 12 23Z" />
      <path fill="#FBBC05" d="M5.83 14.09a6.6 6.6 0 0 1 0-4.18V7.07H2.17a11 11 0 0 0 0 9.86l3.66-2.84Z" />
      <path fill="#EA4335" d="M12 5.36c1.62 0 3.07.56 4.21 1.65l3.15-3.15C17.45 2.09 14.97 1 12 1A11 11 0 0 0 2.17 7.07l3.66 2.84C6.7 7.3 9.13 5.36 12 5.36Z" />
    </svg>
  ) : (
    <svg viewBox="0 0 24 24" className="h-5 w-5" aria-hidden="true">
      <path fill="#0866FF" d="M24 12a12 12 0 1 0-13.88 11.85v-8.38H7.08V12h3.04V9.36c0-3 1.79-4.67 4.53-4.67 1.31 0 2.68.24 2.68.24v2.95h-1.51c-1.49 0-1.96.93-1.96 1.88V12h3.33l-.53 3.47h-2.8v8.38A12 12 0 0 0 24 12Z" />
    </svg>
  );
}

/** Google / Meta buttons. Each is its own form posting to the `socialLogin` Server Action. */
export function SocialButtons({
  google,
  meta,
  portal,
  next,
  divider = "or continue with",
}: {
  google: boolean;
  meta: boolean;
  portal: "staff" | "customer";
  next?: string;
  divider?: string;
}) {
  if (!google && !meta) return null;
  const btn =
    "flex h-11 w-full items-center justify-center gap-2.5 rounded-lg border border-border-strong bg-surface text-sm font-medium text-text transition-colors hover:bg-surface-muted focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring";
  return (
    <div className="mt-6">
      <div className="relative mb-4 flex items-center" role="separator" aria-label={divider}>
        <span className="h-px flex-1 bg-border" />
        <span className="px-3 text-xs uppercase tracking-wide text-muted">{divider}</span>
        <span className="h-px flex-1 bg-border" />
      </div>
      <div className="grid gap-2.5">
        {google && (
          <form action={socialLogin}>
            <input type="hidden" name="provider" value="google" />
            <input type="hidden" name="portal" value={portal} />
            {next && <input type="hidden" name="next" value={next} />}
            <button type="submit" className={btn}>
              <Logo provider="google" /> Continue with Google
            </button>
          </form>
        )}
        {meta && (
          <form action={socialLogin}>
            <input type="hidden" name="provider" value="facebook" />
            <input type="hidden" name="portal" value={portal} />
            {next && <input type="hidden" name="next" value={next} />}
            <button type="submit" className={btn}>
              <Logo provider="facebook" /> Continue with Meta
            </button>
          </form>
        )}
      </div>
    </div>
  );
}
