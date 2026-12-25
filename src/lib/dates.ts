const DAY = new Intl.DateTimeFormat("en-IN", { day: "numeric", month: "short", year: "numeric", timeZone: "Asia/Kolkata" });

/** "24 Dec 2026", in the store's time zone so an order placed after midnight shows the right day. */
export const formatDay = (d: Date): string => DAY.format(d);
