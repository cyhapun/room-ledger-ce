"use client";

import { useState } from "react";
import { LABEL, SelectField, TextField } from "@/components/form";
import { MeterFields } from "@/components/meter-fields";
import {
  NativeSelect,
  NativeSelectOption,
} from "@/components/ui/native-select";
import { formatPeriod } from "@/domain/billing/period";
import {
  type UtilityBasis,
  utilityPeriods,
} from "@/domain/billing/settlement-utilities";
import { formatMoney, formatNumber } from "@/lib/format";
import type { FormState } from "@/lib/forms";

export function UtilityFields({
  basis,
  endedOn,
  state,
}: {
  basis: UtilityBasis;
  endedOn: string;
  state: FormState;
}) {
  const { water, electricity } = utilityPeriods(
    basis,
    /^\d{4}-\d\d-\d\d$/.test(endedOn) ? endedOn : basis.startDate,
  );
  const [omitted, setOmitted] = useState<string[]>([]);
  const [mode, setMode] = useState("");
  const rate = (period: string) =>
    basis.rates.find((r) => r.effectiveFrom <= `${period}-01`);
  const last = electricity[electricity.length - 1];
  const lastPrice = rate(last)?.electricityPrice;
  const multiple = electricity.length > 1;
  const changed = electricity.some(
    (p) => rate(p)?.electricityPrice !== lastPrice,
  );
  const selected = multiple ? mode || (changed ? "" : "common") : "";
  const monthly = selected === "monthly";
  return (
    <>
      {multiple && (
        <div className="space-y-3 rounded-lg border p-3">
          <label className={LABEL} htmlFor="electricityMode">
            Cách tính điện từ {formatPeriod(electricity[0])} đến{" "}
            {formatPeriod(last)}
          </label>
          {changed && (
            <p className="text-sm">
              Giá điện đã thay đổi trong kỳ. Nếu biết chỉ số từng tháng, hãy
              nhập để tính đúng theo giá tháng đó.
            </p>
          )}
          <NativeSelect
            id="electricityMode"
            name="electricityMode"
            className="w-full"
            required
            key={selected}
            defaultValue={selected}
            onChange={(event) => setMode(event.target.value)}
          >
            <NativeSelectOption value="">
              Chọn cách tính điện
            </NativeSelectOption>
            <NativeSelectOption value="monthly">
              Theo chỉ số từng tháng
            </NativeSelectOption>
            <NativeSelectOption value="common">
              Một giá chung cho cả kỳ
            </NativeSelectOption>
          </NativeSelect>
          {selected === "common" && (
            <TextField
              name="commonPrice"
              label="Đơn giá chung (đ/kWh)"
              state={state}
              defaultValue={
                lastPrice === undefined ? "" : formatNumber(lastPrice)
              }
              key={last}
              money
              required
              hint="Giá này chỉ áp dụng cho điện trên hóa đơn thanh lý này."
            />
          )}
          {monthly &&
            electricity
              .slice(0, -1)
              .map((period) => (
                <TextField
                  key={period}
                  name={`index-${period}`}
                  label={`Chỉ số cuối tháng ${formatPeriod(period)}`}
                  state={state}
                  inputMode="numeric"
                  required
                  hint={
                    rate(period)
                      ? `${formatMoney(rate(period)?.electricityPrice ?? 0)}/kWh`
                      : "Chưa có giá điện"
                  }
                />
              ))}
        </div>
      )}
      <MeterFields
        previousIndex={basis.previousIndex}
        state={state}
        label={
          monthly
            ? `Chỉ số khi trả phòng · ${formatPeriod(last)}`
            : "Chỉ số điện mới"
        }
        replacementField={
          monthly ? (
            <SelectField
              name="replacementPeriod"
              label="Tháng thay công tơ"
              state={state}
              options={[
                { value: "", label: "Chọn tháng" },
                ...electricity.map((period) => ({
                  value: period,
                  label: formatPeriod(period),
                })),
              ]}
            />
          ) : undefined
        }
      />
      <fieldset className="space-y-1 rounded-lg border p-3">
        <legend className={LABEL}>Tiền nước chưa lập hóa đơn</legend>
        <input type="hidden" name="waterSelection" value="yes" />
        {water.length === 0 ? (
          <p className="text-sm">Đã tính đủ các tháng nước.</p>
        ) : (
          <p className="text-muted-foreground text-sm">
            Mỗi tháng tính một lần cho cả phòng. Bỏ chọn tháng được miễn.
          </p>
        )}
        {water.map((period) => {
          const fee = rate(period)?.waterFee;
          return (
            <label
              key={period}
              className="flex min-h-11 items-center gap-2 text-sm"
            >
              <input
                type="checkbox"
                className="size-5 accent-primary"
                name={`water-${period}`}
                // A server action resets the form to these defaults after a preview.
                key={String(omitted.includes(period))}
                defaultChecked={!omitted.includes(period)}
                onChange={(e) =>
                  setOmitted(
                    e.target.checked
                      ? omitted.filter((p) => p !== period)
                      : [...omitted, period],
                  )
                }
              />
              Tháng {formatPeriod(period)}{" "}
              <span className="ml-auto font-semibold tabular-nums">
                {fee === undefined ? "Chưa có giá" : formatMoney(fee)}
              </span>
            </label>
          );
        })}
      </fieldset>
    </>
  );
}
