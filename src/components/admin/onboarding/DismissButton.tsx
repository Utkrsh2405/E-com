"use client";

import { useTransition } from "react";
import { Button } from "@/components/ui";
import { dismissSetupGuide } from "./actions";

export function DismissButton() {
  const [pending, start] = useTransition();
  return (
    <Button size="sm" variant="ghost" loading={pending} onClick={() => start(() => dismissSetupGuide())}>
      Dismiss guide
    </Button>
  );
}
