import type { ReactNode } from "react";
import { Suspense } from "react";
import { cookies } from "next/headers";
import { notFound } from "next/navigation";
import { connection } from "next/server";
import { Icon } from "@/components/admin/icons";
import { Alert } from "@/components/ui";
import { getAuthSettings } from "@/lib/auth/settings";
import { SETUP_COOKIE, verifyUnlockCookie } from "@/lib/setup/guards";
import { getSetupDecision } from "@/lib/setup/server";
import { SetupWizard } from "./wizard";

export const metadata = { title: "Set up your store", robots: { index: false, follow: false } };

function Shell({ children }: { children: ReactNode }) {
  return (
    <main className="app-scope min-h-screen bg-surface-muted px-4 py-10 sm:py-16">
      <div className="mx-auto w-full max-w-xl">
        <div className="mb-6 flex items-center gap-2.5">
          <span className="flex h-9 w-9 items-center justify-center rounded-lg bg-accent text-accent-foreground">
            <Icon name="store" className="h-5 w-5" />
          </span>
          <span className="text-lg font-semibold text-text">Store setup</span>
        </div>
        {children}
      </div>
    </main>
  );
}

const Code = ({ children }: { children: ReactNode }) => <code className="rounded bg-surface-muted px-1.5 py-0.5 text-[13px]">{children}</code>;

async function Content() {
  await connection();
  const d = await getSetupDecision();
  if (d.status === "closed") notFound();

  if (d.status === "db_error") {
    return (
      <Alert tone="danger" title="Cannot reach the database">
        Check that <Code>DATABASE_URL</Code> is set in your Vercel project and that the migrations were applied (<Code>npx prisma migrate deploy</Code> against the
        same database). Then reload this page.
      </Alert>
    );
  }
  if (d.status === "needs_auth_secret") {
    return (
      <Alert tone="danger" title="AUTH_SECRET is missing">
        Add an <Code>AUTH_SECRET</Code> environment variable (a long random string, for example from <Code>npx auth secret</Code>), redeploy, then reload this page.
      </Alert>
    );
  }
  if (d.status === "needs_token") {
    return (
      <div className="space-y-4 rounded-xl border border-border bg-surface p-6">
        <h1 className="text-xl font-semibold text-text">One more step: set a setup token</h1>
        <p className="text-sm text-muted">So that nobody else can claim your new store first, setup needs a secret only you know.</p>
        <ol className="list-decimal space-y-2 pl-5 text-sm text-text">
          <li>In Vercel, open your project, then Settings, then Environment Variables.</li>
          <li>
            Add <Code>SETUP_TOKEN</Code> with a long random value (at least 20 characters). Keep a copy.
          </li>
          <li>Redeploy (Deployments, then Redeploy), and come back to this page.</li>
        </ol>
      </div>
    );
  }

  let minLength = 10;
  try {
    minLength = (await getAuthSettings()).minPasswordLength;
  } catch {
    /* default */
  }
  const unlocked = verifyUnlockCookie(process.env.AUTH_SECRET, (await cookies()).get(SETUP_COOKIE)?.value);
  return <SetupWizard requireToken={d.requireToken} warnNoToken={d.warnNoToken} unlocked={unlocked} minLength={minLength} />;
}

export default function SetupPage() {
  return (
    <Shell>
      <Suspense fallback={<div className="h-72 animate-pulse rounded-xl bg-surface" aria-hidden="true" />}>
        <Content />
      </Suspense>
    </Shell>
  );
}
