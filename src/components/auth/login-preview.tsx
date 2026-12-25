"use client";

// Live mini-preview of the customer login box for the current (unsaved) switch state.
export type PreviewState = {
  password: boolean;
  emailOtp: boolean;
  googleVisible: boolean;
  metaVisible: boolean;
  signup: boolean;
};

const bar = "flex h-8 items-center justify-center rounded-md border border-border-strong bg-surface text-[12px] font-medium text-text";

export function LoginPreview({ state }: { state: PreviewState }) {
  const social = state.googleVisible || state.metaVisible;
  return (
    <div aria-label="Preview of the customer sign-in box" className="mx-auto w-full max-w-[260px] space-y-2.5 rounded-xl border border-border bg-surface p-4 shadow-sm">
      <p className="text-center text-[13px] font-semibold text-text">Sign in</p>
      {state.password && (
        <div className="space-y-1.5">
          <div className="h-7 rounded-md border border-border bg-surface-muted px-2 text-[11px] leading-7 text-muted">Email</div>
          <div className="h-7 rounded-md border border-border bg-surface-muted px-2 text-[11px] leading-7 text-muted">Password</div>
          <div className="flex h-8 items-center justify-center rounded-md bg-accent text-[12px] font-medium text-accent-foreground">Sign in</div>
        </div>
      )}
      {state.emailOtp && <div className={bar}>Email me a code</div>}
      {social && (
        <>
          <p className="text-center text-[10px] uppercase tracking-wide text-muted">or continue with</p>
          {state.googleVisible && <div className={bar}>Continue with Google</div>}
          {state.metaVisible && <div className={bar}>Continue with Meta</div>}
        </>
      )}
      {!state.password && !state.emailOtp && !social && <p className="text-center text-[12px] text-danger">No sign-in method is visible.</p>}
      {state.signup && <p className="text-center text-[11px] text-muted">New here? Create an account</p>}
    </div>
  );
}
