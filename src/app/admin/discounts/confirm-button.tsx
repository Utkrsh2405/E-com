"use client";

import type { ComponentProps } from "react";
import { Button } from "@/components/ui";

/** Submit button that asks for confirmation first (destructive actions). */
export default function ConfirmButton({ message, onClick, ...rest }: ComponentProps<typeof Button> & { message: string }) {
  return (
    <Button
      {...rest}
      onClick={(e) => {
        if (!confirm(message)) e.preventDefault();
        else onClick?.(e);
      }}
    />
  );
}
