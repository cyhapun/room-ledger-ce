const dateInVietnam = new Intl.DateTimeFormat("en-CA", {
  timeZone: "Asia/Ho_Chi_Minh",
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
});

/** The date in Vietnam, YYYY-MM-DD, wherever the server runs. */
export function vietnamDate(time: Date): string {
  return dateInVietnam.format(time);
}

export function today(): string {
  return vietnamDate(new Date());
}
