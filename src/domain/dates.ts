// ============================================================
// Local calendar dates as `YYYY-MM-DD` strings, and ISO weeks as
// `YYYY-Www`. Arithmetic runs on UTC midnights of those dates, so a
// daylight-saving change can never make a day 23 or 25 hours long, and
// strings compare correctly with < and >.
// ============================================================

export type LocalDate = string;
export type IsoWeek = string;

const DAY_MS = 86_400_000;

const pad = (n: number, width = 2) => String(n).padStart(width, '0');

/** The local calendar date of an instant, on this device's clock and zone. */
export function localDate(at: Date): LocalDate {
  return `${at.getFullYear()}-${pad(at.getMonth() + 1)}-${pad(at.getDate())}`;
}

/** Hours after midnight a day may run on to (a night owl's day ends at 2am, say). */
export const MAX_DAY_END = 4;

/**
 * The day an instant belongs to when days end `endsAt` hours after
 * midnight: until then, the small hours still count as the day before.
 */
export function dayOf(at: Date, endsAt = 0): LocalDate {
  const date = localDate(at);
  return at.getHours() < endsAt ? addDays(date, -1) : date;
}

/** Today for this document: the day `now` belongs to under its "Day ends at" setting. */
export function todayOf(doc: { settings: { dayEndsAt: number } }, now: Date): LocalDate {
  return dayOf(now, doc.settings.dayEndsAt);
}

/** Minutes since local midnight. */
export function localMinutes(at: Date): number {
  return at.getHours() * 60 + at.getMinutes();
}

function toUtc(date: LocalDate): number {
  const [y, m, d] = date.split('-').map(Number) as [number, number, number];
  return Date.UTC(y, m - 1, d);
}

function fromUtc(ms: number): LocalDate {
  const d = new Date(ms);
  return `${d.getUTCFullYear()}-${pad(d.getUTCMonth() + 1)}-${pad(d.getUTCDate())}`;
}

export function isDate(value: unknown): value is LocalDate {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  return fromUtc(toUtc(value)) === value;
}

export function addDays(date: LocalDate, days: number): LocalDate {
  return fromUtc(toUtc(date) + days * DAY_MS);
}

/** Whole days from `a` to `b` (positive when `b` is later). */
export function daysBetween(a: LocalDate, b: LocalDate): number {
  return Math.round((toUtc(b) - toUtc(a)) / DAY_MS);
}

/** 0 = Sunday … 6 = Saturday, as Date.getDay. */
export function weekday(date: LocalDate): number {
  return new Date(toUtc(date)).getUTCDay();
}

export function daysInMonth(year: number, month: number): number {
  return new Date(Date.UTC(year, month, 0)).getUTCDate();
}

export function parts(date: LocalDate): { year: number; month: number; day: number } {
  const [year, month, day] = date.split('-').map(Number) as [number, number, number];
  return { year, month, day };
}

export function makeDate(year: number, month: number, day: number): LocalDate {
  return `${pad(year, 4)}-${pad(month)}-${pad(day)}`;
}

/** Months from `a`'s month to `b`'s month. */
export function monthsBetween(a: LocalDate, b: LocalDate): number {
  const pa = parts(a);
  const pb = parts(b);
  return (pb.year - pa.year) * 12 + (pb.month - pa.month);
}

/** The ISO 8601 week a date falls in: weeks start on Monday, week 1 holds the year's first Thursday. */
export function isoWeek(date: LocalDate): IsoWeek {
  const ms = toUtc(date);
  const dow = (new Date(ms).getUTCDay() + 6) % 7; // Monday 0
  const thursday = new Date(ms + (3 - dow) * DAY_MS);
  const year = thursday.getUTCFullYear();
  const week = Math.floor((thursday.getTime() - Date.UTC(year, 0, 1)) / DAY_MS / 7) + 1;
  return `${year}-W${pad(week)}`;
}

/** The Monday that starts an ISO week. */
export function weekStart(week: IsoWeek): LocalDate {
  const [y, w] = week.split('-W').map(Number) as [number, number];
  const jan4 = Date.UTC(y, 0, 4);
  const dow = (new Date(jan4).getUTCDay() + 6) % 7;
  return fromUtc(jan4 - dow * DAY_MS + (w - 1) * 7 * DAY_MS);
}

export function addWeeks(week: IsoWeek, weeks: number): IsoWeek {
  return isoWeek(addDays(weekStart(week), weeks * 7));
}

/** The dates from `from` to `to`, both included; empty when `to` is earlier. */
export function dateRange(from: LocalDate, to: LocalDate): LocalDate[] {
  const out: LocalDate[] = [];
  for (let d = from; d <= to; d = addDays(d, 1)) out.push(d);
  return out;
}
