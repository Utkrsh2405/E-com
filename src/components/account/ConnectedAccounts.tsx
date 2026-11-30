"use client";

import { useActionState } from "react";
import { signIn } from "next-auth/react";
import { Badge, Button } from "@/components/ui";
import { disconnectAccount } from "@/lib/users/actions";
import { Feedback } from "./Feedback";

type Account = { id: string; provider: string; email: string | null };

const LABEL: Record<string, string> = { google: "Google", facebook: "Meta (Facebook)" };

function Row({ a }: { a: Account }) {
  const [state, action, pending] = useActionState(disconnectAccount, undefined);
  return (
    <li className="space-y-2 py-3">
      <div className="flex items-center justify-between gap-3">
        <div className="min-w-0">
          <p className="text-sm font-medium text-text">{LABEL[a.provider] ?? a.provider}</p>
          {a.email && <p className="truncate text-xs text-muted">{a.email}</p>}
        </div>
        <form action={action}>
          <input type="hidden" name="accountId" value={a.id} />
          <Button type="submit" size="sm" variant="secondary" loading={pending}>Disconnect</Button>
        </form>
      </div>
      <Feedback state={state} />
    </li>
  );
}

/**
 * Connect uses the normal Google sign-in while signed in. Linking relies on the auth-core social callback
 * (same verified email => account is linked). Meta can be disconnected here; to connect it, sign in with Meta
 * from the login page using the same email address.
 */
export function ConnectedAccounts({
  accounts,
  googleEnabled,
  callbackUrl,
}: {
  accounts: Account[];
  googleEnabled: boolean;
  callbackUrl: string;
}) {
  const hasGoogle = accounts.some((a) => a.provider === "google");
  return (
    <div>
      {accounts.length ? (
        <ul className="divide-y divide-border">
          {accounts.map((a) => (
            <Row key={a.id} a={a} />
          ))}
        </ul>
      ) : (
        <p className="text-sm text-muted">No social accounts connected.</p>
      )}
      <div className="mt-4 flex flex-wrap items-center gap-3">
        {googleEnabled && !hasGoogle && (
          <Button variant="secondary" size="sm" onClick={() => void signIn("google", { callbackUrl })}>
            Connect Google
          </Button>
        )}
        {!googleEnabled && <Badge tone="neutral">Social sign-in is not enabled</Badge>}
      </div>
      <p className="mt-2 text-xs text-muted">
        Connecting works when the Google account uses the same verified email as this account. To link Meta, sign in with Meta from the login page using this email.
      </p>
    </div>
  );
}
