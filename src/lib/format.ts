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
