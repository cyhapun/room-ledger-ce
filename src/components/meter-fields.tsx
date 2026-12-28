"use client";

import { useState } from "react";
import { TextField } from "@/components/form";
import { formatNumber } from "@/lib/format";
import type { FormState } from "@/lib/forms";

/** The new index, and the two extra ones needed when a meter was replaced. */
export function MeterFields({
  previousIndex,
  state,
  autoFocus,
  replacementField,
  label = "Chỉ số điện mới",
}: {
  previousIndex: number;
  autoFocus?: boolean;
  replacementField?: React.ReactNode;
  label?: string;
  state: FormState;
}) {
  const [replaced, setReplaced] = useState(false);
  return (
    <div className="space-y-4">
      <TextField
        name="currentIndex"
        label={label}
        hint={`Chỉ số cũ: ${formatNumber(previousIndex)}`}
        state={state}
        inputMode="numeric"
        autoFocus={autoFocus}
        required
      />
      <label className="flex min-h-10 w-fit items-center gap-2.5 text-sm">
        <input
          // React resets the box after a preview, back to this default.
          key={String(replaced)}
          type="checkbox"
          name="meterReplaced"
          className="size-5 accent-primary"
          defaultChecked={replaced}
          onChange={(event) => setReplaced(event.target.checked)}
        />
        Đã thay công tơ từ lần ghi trước
      </label>
      {replaced && (
        <div className="grid gap-4 sm:grid-cols-2">
          {replacementField}
          <TextField
            name="finalIndex"
            label="Số cuối của công tơ cũ"
            state={state}
            inputMode="numeric"
            required
          />
          <TextField
            name="newStartIndex"
            label="Số đầu của công tơ mới"
            state={state}
            defaultValue="0"
            inputMode="numeric"
            required
          />
        </div>
      )}
    </div>
  );
}
