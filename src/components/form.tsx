"use client";

import { useActionState, useId, useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  NativeSelect,
  NativeSelectOption,
} from "@/components/ui/native-select";
import type { FormState } from "@/lib/forms";

export type FormAction = (
  state: FormState,
  formData: FormData,
) => Promise<FormState>;

type FieldProps = {
  name: string;
  label: string;
  hint?: string;
  state: FormState;
};

function useField({ name, hint, state }: FieldProps) {
  const id = useId();
  const error = state.fieldErrors?.[name];
  return {
    error,
    control: {
      id,
      name,
      "aria-invalid": error ? true : undefined,
      "aria-describedby": error || hint ? `${id}-note` : undefined,
    },
  };
}

function FieldFrame({
  id,
  label,
  hint,
  error,
  children,
}: {
  id: string;
  label: string;
  hint?: string;
  error?: string;
  children: React.ReactNode;
}) {
  return (
    <div className="space-y-1.5">
      <label
        htmlFor={id}
        className="block font-semibold text-muted-foreground text-sm"
      >
        {label}
      </label>
      {children}
      {(error || hint) && (
        <p
          id={`${id}-note`}
          className={
            error ? "text-destructive text-sm" : "text-muted-foreground text-sm"
          }
        >
          {error ?? hint}
        </p>
      )}
    </div>
  );
}

export function TextField({
  defaultValue,
  ...props
}: FieldProps & {
  defaultValue?: string;
  type?: "text" | "date";
  inputMode?: "numeric" | "tel";
  max?: string;
  required?: boolean;
  autoComplete?: string;
}) {
  const { name, label, hint, state, ...input } = props;
  const { control, error } = useField(props);
  return (
    <FieldFrame id={control.id} label={label} hint={hint} error={error}>
      <Input
        autoComplete="off"
        {...input}
        {...control}
        defaultValue={state.values?.[name] ?? defaultValue}
      />
    </FieldFrame>
  );
}

export function SelectField({
  defaultValue,
  options,
  onChange,
  ...props
}: FieldProps & {
  defaultValue?: string;
  onChange?: (value: string) => void;
  options: { value: string; label: string }[];
}) {
  const { name, label, hint, state } = props;
  const { control, error } = useField(props);
  const value = state.values?.[name] ?? defaultValue;
  return (
    <FieldFrame id={control.id} label={label} hint={hint} error={error}>
      {/* The key makes React keep the choice when it resets the form. */}
      <NativeSelect
        key={value}
        {...control}
        defaultValue={value}
        onChange={(event) => onChange?.(event.target.value)}
        className="w-full"
      >
        {options.map((option) => (
          <NativeSelectOption key={option.value} value={option.value}>
            {option.label}
          </NativeSelectOption>
        ))}
      </NativeSelect>
    </FieldFrame>
  );
}

export function FormError({ state }: { state: FormState }) {
  return (
    state.error && (
      <p
        role="alert"
        className="rounded-lg bg-destructive/10 px-3 py-2 text-destructive text-sm"
      >
        {state.error}
      </p>
    )
  );
}

/** A button that asks once more, or for a reason, before it runs an action. */
export function ConfirmButton({
  action,
  label,
  question,
  confirmLabel,
  reasonLabel,
  size,
}: {
  action: FormAction;
  label: string;
  question: string;
  confirmLabel: string;
  /** Asks for a reason, sent as `reason`. */
  reasonLabel?: string;
  size?: "sm";
}) {
  const [asking, setAsking] = useState(false);
  const [state, formAction, pending] = useActionState(action, {});
  if (!asking) {
    return (
      <Button
        type="button"
        variant="outline"
        size={size}
        onClick={() => setAsking(true)}
      >
        {label}
      </Button>
    );
  }
  return (
    <form action={formAction} className="space-y-2">
      <p className="text-sm">{question}</p>
      {reasonLabel && (
        <TextField name="reason" label={reasonLabel} state={state} required />
      )}
      <FormError state={state} />
      <div className="flex gap-2">
        <Button
          type="submit"
          variant="destructive"
          size={size}
          disabled={pending}
        >
          {confirmLabel}
        </Button>
        <Button
          type="button"
          variant="outline"
          size={size}
          onClick={() => setAsking(false)}
        >
          Thôi
        </Button>
      </div>
    </form>
  );
}
