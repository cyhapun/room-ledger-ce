"use client";

import { useActionState } from "react";
import { type FormAction, FormError } from "@/components/form";
import { Button } from "@/components/ui/button";

export function CheckButton({
  action,
  label,
  description,
}: {
  action: FormAction;
  label: string;
  /** Tells buttons with one label apart for screen readers. */
  description: string;
}) {
  const [state, formAction, pending] = useActionState(action, {});
  return (
    <form action={formAction} className="space-y-2">
      <Button
        type="submit"
        variant="outline"
        size="sm"
        disabled={pending}
        aria-label={`${label}: ${description}`}
      >
        {label}
      </Button>
      <FormError state={state} />
    </form>
  );
}
