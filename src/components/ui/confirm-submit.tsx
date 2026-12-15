"use client";

import { SubmitButton } from "@/components/ui/submit-button";

export function ConfirmSubmit({
  message,
  children,
  ...props
}: React.ComponentProps<typeof SubmitButton> & { message: string }) {
  return (
    <SubmitButton
      {...props}
      onClick={(event) => {
        if (!window.confirm(message)) event.preventDefault();
      }}
    >
      {children}
    </SubmitButton>
  );
}
