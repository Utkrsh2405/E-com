"use client";

import { Button, type ButtonProps } from "@/components/ui";

/** Submit button that asks for confirmation first. */
export function ConfirmSubmit({ message, ...rest }: ButtonProps & { message: string }) {
  return (
    <Button
      type="submit"
      {...rest}
      onClick={(e) => {
        if (!confirm(message)) e.preventDefault();
      }}
    />
  );
}
