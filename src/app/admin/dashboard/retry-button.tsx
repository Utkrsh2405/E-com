"use client";

import { useRouter } from "next/navigation";
import { useTransition } from "react";
import { Button } from "@/components/ui";

/** Inline retry for a failed widget: re-renders the server tree (the failed widget is not cached). */
export function WidgetError({ message = "This widget could not be loaded." }: { message?: string }) {
  const router = useRouter();
  const [pending, start] = useTransition();
  return (
    <div role="alert" className="flex flex-col items-start gap-3 rounded-lg border border-danger/30 bg-danger-soft p-4 text-sm text-danger">
      <p>{message}</p>
      <Button size="sm" variant="secondary" loading={pending} onClick={() => start(() => router.refresh())}>
        Retry
      </Button>
    </div>
  );
}
