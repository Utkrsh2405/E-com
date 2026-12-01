import { Suspense } from "react";
import type { Metadata } from "next";
import { unsubscribeSecret } from "@/lib/abandoned/engine";
import { verifyUnsubscribeToken } from "@/lib/abandoned/unsubscribe-token";
import UnsubscribeForm from "./UnsubscribeForm";

export const metadata: Metadata = { title: "Unsubscribe", robots: { index: false, follow: false }, referrer: "no-referrer" };

function mask(email: string): string {
  const [u, d] = email.split("@");
  return `${u.slice(0, 1)}***@${d}`;
}

async function Body({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  const email = verifyUnsubscribeToken(token, unsubscribeSecret());
  if (!email) {
    return (
      <div className="space-y-2">
        <h1 className="text-xl font-semibold">Link not valid</h1>
        <p className="text-sm text-muted">This unsubscribe link is invalid or incomplete. Use the link from the latest email we sent you.</p>
      </div>
    );
  }
  return <UnsubscribeForm token={token} maskedEmail={mask(email)} />;
}

export default function UnsubscribePage({ params }: { params: Promise<{ token: string }> }) {
  return (
    <main className="mx-auto flex min-h-dvh max-w-md items-center px-4">
      <div className="w-full rounded-2xl border border-border bg-surface p-6 text-text shadow-sm">
        <Suspense fallback={<p className="text-sm text-muted">Loading...</p>}>
          <Body params={params} />
        </Suspense>
      </div>
    </main>
  );
}
