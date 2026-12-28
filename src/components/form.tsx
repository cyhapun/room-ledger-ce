"use client";

import { Eye, EyeOff } from "lucide-react";
import { useActionState, useId, useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  NativeSelect,
  NativeSelectOption,
} from "@/components/ui/native-select";
import type { FormState } from "@/lib/forms";
import { groupDigits } from "@/lib/numbers";
import { cn } from "@/lib/utils";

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

export const LABEL = "block font-semibold text-muted-foreground text-sm";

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
      <label htmlFor={id} className={LABEL}>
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
  money = false,
  ...props
}: FieldProps & {
  /** Adds the dots while an amount is typed. */
  money?: boolean;
  defaultValue?: string;
  type?: "text" | "date";
  inputMode?: "numeric" | "tel";
  max?: string;
  required?: boolean;
  autoComplete?: string;
  /** For the one field that is always typed first. */
  autoFocus?: boolean;
  onChange?: React.ChangeEventHandler<HTMLInputElement>;
}) {
  const { name, label, hint, state, ...input } = props;
  const { control, error } = useField(props);
  return (
    <FieldFrame id={control.id} label={label} hint={hint} error={error}>
      <Input
        autoComplete="off"
        onInput={money ? showDots : undefined}
        inputMode={money ? "numeric" : undefined}
        {...input}
        {...control}
        defaultValue={state.values?.[name] ?? defaultValue}
      />
    </FieldFrame>
  );
}

function showDots({ currentTarget: input }: React.FormEvent<HTMLInputElement>) {
  const grouped = groupDigits(
    input.value,
    input.selectionEnd ?? input.value.length,
  );
  if (grouped && grouped.text !== input.value) {
    input.value = grouped.text;
    input.setSelectionRange(grouped.cursor, grouped.cursor);
  }
}

/** For a new password, with a button that shows it. */
export function NewPasswordField(props: FieldProps) {
  const { label, hint } = props;
  const { control, error } = useField(props);
  const [shown, setShown] = useState(false);
  const Icon = shown ? EyeOff : Eye;
  return (
    <FieldFrame id={control.id} label={label} hint={hint} error={error}>
      <div className="relative">
        <Input
          {...control}
          type={shown ? "text" : "password"}
          autoComplete="new-password"
          required
          className="pr-12"
        />
        <button
          type="button"
          onClick={() => setShown(!shown)}
          aria-label={shown ? "Ẩn mật khẩu" : "Hiện mật khẩu"}
          className="absolute inset-y-0 right-0 flex w-11 items-center justify-center rounded-r-[10px] text-muted-foreground hover:text-primary"
        >
          <Icon className="size-4.5" aria-hidden />
        </button>
      </div>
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

/** The buttons under a form. They share the whole width of a phone. */
export function FormActions({ children }: { children: React.ReactNode }) {
  return (
    <div className="flex flex-wrap gap-2 pt-1 max-sm:*:min-w-fit max-sm:*:flex-1">
      {children}
    </div>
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
        className={size ? undefined : "max-sm:w-full"}
        onClick={() => setAsking(true)}
      >
        {label}
      </Button>
    );
  }
  return (
    <form
      action={formAction}
      className={cn(
        "max-w-lg space-y-3 rounded-xl border p-3",
        size ? "bg-muted" : "bg-card md:p-4",
      )}
    >
      <p className="text-pretty text-sm">{question}</p>
      {reasonLabel && (
        <TextField name="reason" label={reasonLabel} state={state} required />
      )}
      <FormError state={state} />
      <FormActions>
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
      </FormActions>
    </form>
  );
}
