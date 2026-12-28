const dateInVietnam = new Intl.DateTimeFormat("en-CA", {
  timeZone: "Asia/Ho_Chi_Minh",
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
});

/** Today in Vietnam, YYYY-MM-DD, wherever the server runs. */
export function today(now = new Date()): string {
  return dateInVietnam.format(now);
}
