// Pure date helpers. Dates are `YYYY-MM-DD` strings; instants are ISO strings or epoch ms.

const DAY_MS = 86_400_000;

export const MONTH_SHORT = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"] as const;
export const MONTH_LONG = [
  "january", "february", "march", "april", "may", "june",
  "july", "august", "september", "october", "november", "december",
] as const;
export const MONTH_LETTER = ["J", "F", "M", "A", "M", "J", "J", "A", "S", "O", "N", "D"] as const;
export const WEEKDAY_LONG = ["monday", "tuesday", "wednesday", "thursday", "friday", "saturday", "sunday"] as const;

/** Parses a WHOOP timezone offset (`-05:00`, `+05:30`, `Z`) into minutes east of UTC. */
export function offsetMinutes(offset: string): number {
  if (offset === "Z") return 0;
  const m = /^([+-])(\d{2}):(\d{2})$/.exec(offset);
  if (!m) return 0;
  const mins = Number(m[2]) * 60 + Number(m[3]);
  return m[1] === "-" ? -mins : mins;
}

/** `UTC+05:30`, `UTC-05:00` or `UTC`. */
export function offsetLabel(offset: string): string {
  const mins = offsetMinutes(offset);
  if (mins === 0) return "UTC";
  const sign = mins < 0 ? "-" : "+";
  const abs = Math.abs(mins);
  const hh = String(Math.floor(abs / 60)).padStart(2, "0");
  const mm = String(abs % 60).padStart(2, "0");
  return `UTC${sign}${hh}:${mm}`;
}

export function toMs(iso: string): number {
  return Date.parse(iso);
}

/** Local calendar date of an instant, in the given offset. */
export function localDate(ms: number, offset: string): string {
  return new Date(ms + offsetMinutes(offset) * 60_000).toISOString().slice(0, 10);
}

/** Minutes after local midnight of an instant, in the given offset. */
export function localMinuteOfDay(ms: number, offset: string): number {
  const d = new Date(ms + offsetMinutes(offset) * 60_000);
  return d.getUTCHours() * 60 + d.getUTCMinutes();
}

export function dateToMs(date: string): number {
  return Date.parse(`${date}T00:00:00.000Z`);
}

export function addDays(date: string, n: number): string {
  return new Date(dateToMs(date) + n * DAY_MS).toISOString().slice(0, 10);
}

export function daysBetween(a: string, b: string): number {
  return Math.round((dateToMs(b) - dateToMs(a)) / DAY_MS);
}

export function monthIndex(date: string): number {
  return Number(date.slice(5, 7)) - 1;
}

export function dayOfMonth(date: string): number {
  return Number(date.slice(8, 10));
}

/** Monday = 0 to Sunday = 6. */
export function weekdayIndex(date: string): number {
  return (new Date(dateToMs(date)).getUTCDay() + 6) % 7;
}

export function isWeekend(date: string): boolean {
  return weekdayIndex(date) >= 5;
}

export function lastDayOfMonth(year: number, month: number): string {
  return new Date(Date.UTC(year, month + 1, 0)).toISOString().slice(0, 10);
}

/** `Mar 4`. */
export function shortDate(date: string): string {
  return `${MONTH_SHORT[monthIndex(date)]} ${dayOfMonth(date)}`;
}

export interface WrapWindow {
  year: number;
  start: string;
  end: string;
  /** Instant passed to WHOOP as `start`: Dec 31 of the previous year at 00:00:00.000Z. */
  fetchStart: string;
}

/**
 * The wrap year is the current calendar year in UTC, except in January, when it is the previous
 * year. The window runs Jan 1 to today, or to Dec 31 for a past year.
 */
export function wrapWindow(asOf: string): WrapWindow {
  const now = new Date(asOf);
  const y = now.getUTCFullYear();
  const january = now.getUTCMonth() === 0;
  const year = january ? y - 1 : y;
  const today = now.toISOString().slice(0, 10);
  const end = january ? `${year}-12-31` : today;
  return { year, start: `${year}-01-01`, end, fetchStart: `${year - 1}-12-31T00:00:00.000Z` };
}
