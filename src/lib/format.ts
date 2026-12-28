const number = new Intl.NumberFormat("vi-VN");

/** 2000000 becomes "2.000.000". */
export function formatNumber(value: number): string {
  return number.format(value);
}

export function formatMoney(value: number): string {
  return `${number.format(value)} đ`;
}

/** 2027-05-20 becomes "20/05/2027". */
export function formatDate(date: string): string {
  return date.split("-").reverse().join("/");
}

const millions = new Intl.NumberFormat("vi-VN", { maximumFractionDigits: 2 });

/** For the axis of a chart: 12500000 becomes "12,5 tr". */
export function formatShortMoney(value: number): string {
  return value === 0 ? "0" : `${millions.format(value / 1_000_000)} tr`;
}
