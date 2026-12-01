"use client";

import { Alert, Button, ButtonLink, Card, CardBody } from "@/components/ui";

// Error boundary for the admin area. ForbiddenError (missing permission / expired session) is thrown by
// requirePermission(); in production the message is redacted, so show a neutral, actionable page.
export default function AdminError({ reset }: { error: Error & { digest?: string }; reset: () => void }) {
  return (
    <Card className="mx-auto max-w-lg">
      <CardBody className="space-y-5">
        <Alert tone="danger" title="Access denied or something went wrong">
          You may not have permission to view this page, or your session may have expired.
        </Alert>
        <div className="flex flex-wrap gap-2">
          <ButtonLink href="/admin-login" variant="primary">Sign in again</ButtonLink>
          <ButtonLink href="/admin" variant="secondary">Back to admin</ButtonLink>
          <Button variant="ghost" onClick={() => reset()}>Retry</Button>
        </div>
      </CardBody>
    </Card>
  );
}
