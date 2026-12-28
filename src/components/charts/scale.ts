const STEPS = [1, 2, 2.5, 5, 10];
const WANTED_TICKS = 4;

/** Round numbers for an axis that contains zero and every value. */
export function axisTicks(values: readonly number[]): number[] {
  const high = Math.max(0, ...values);
  const low = Math.min(0, ...values);
  if (high === low) {
    return [0, 1];
  }
  const rough = (high - low) / WANTED_TICKS;
  const size = 10 ** Math.floor(Math.log10(rough));
  const factor = STEPS.find((step) => step * size >= rough) ?? 10;
  // Everything shown here is a count or whole money.
  const step = Math.max(1, Math.round(factor * size));
  const first = Math.floor(low / step);
  const last = Math.ceil(high / step);
  return Array.from({ length: last - first + 1 }, (_, i) => (first + i) * step);
}
