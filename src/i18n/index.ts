// ============================================================
// Every word Habitual shows goes through t(), from one table per
// language. English is the only table so far; another language is a
// new file with the same keys, picked by detectLocale.
// ============================================================

import { eyebrowDate } from 'dusk-dawn/dates';
import en from './en';

export type MessageKey = keyof typeof en;
type PluralForms = { one: string; other: string; zero?: string; two?: string; few?: string; many?: string };
export type Params = Record<string, string | number>;
export type Translate = (key: MessageKey, params?: Params) => string;

const LOCALE = 'en';
const rules = new Intl.PluralRules(LOCALE);

function format(template: string, params?: Params): string {
  if (!params) return template;
  return template.replace(/\{(\w+)\}/g, (m, name: string) => (name in params ? String(params[name]) : m));
}

export const t: Translate = (key, params) => {
  const msg = en[key] as string | PluralForms;
  if (typeof msg === 'string') return format(msg, params);
  const count = Number(params?.count ?? 0);
  // English plural rules never say "zero"; a message may still word nothing its own way.
  const form = count === 0 && msg.zero ? 'zero' : (rules.select(count) as keyof PluralForms);
  return format(msg[form] ?? msg.other, params);
};

export function locale(): string {
  return LOCALE;
}

const numberFormat = new Intl.NumberFormat(LOCALE);
/** 12,480 */
export const n = (value: number) => numberFormat.format(value);

/** "Tuesday 1 December" in the reader's own order. */
export function longDate(date: string): string {
  const [y, m, d] = date.split('-').map(Number) as [number, number, number];
  return new Date(y, m - 1, d).toLocaleDateString(LOCALE, { weekday: 'long', day: 'numeric', month: 'long' });
}

/** The header's eyebrow (style.md §8.8): "Saturday 5 December", day first. */
export function eyebrow(date: string): string {
  const [y, m, d] = date.split('-').map(Number) as [number, number, number];
  return eyebrowDate(new Date(y, m - 1, d), LOCALE);
}

/** "1 Dec" */
export function shortDate(date: string): string {
  const [y, m, d] = date.split('-').map(Number) as [number, number, number];
  return new Date(y, m - 1, d).toLocaleDateString(LOCALE, { day: 'numeric', month: 'short' });
}

/** "Mon 4 Jan". */
export function dayDate(date: string): string {
  const [y, m, d] = date.split('-').map(Number) as [number, number, number];
  return new Date(y, m - 1, d).toLocaleDateString(LOCALE, { weekday: 'short', day: 'numeric', month: 'short' });
}

export function timeOfDay(iso: string): string {
  return new Date(iso).toLocaleTimeString(LOCALE, { hour: 'numeric', minute: '2-digit' });
}

const WEEKDAYS = Array.from({ length: 7 }, (_, i) => new Date(2026, 10, 29 + i).toLocaleDateString(LOCALE, { weekday: 'short' }));
/** Short weekday names, 0 = Sunday. */
export const weekdayShort = (day: number) => WEEKDAYS[day] ?? '';
const WEEKDAYS_LONG = Array.from({ length: 7 }, (_, i) => new Date(2026, 10, 29 + i).toLocaleDateString(LOCALE, { weekday: 'long' }));
export const weekdayLong = (day: number) => WEEKDAYS_LONG[day] ?? '';
export const monthLong = (month: number) => new Date(2026, month - 1, 1).toLocaleDateString(LOCALE, { month: 'long' });

/** "1st", "22nd" */
export function ordinal(day: number): string {
  const s = ['th', 'st', 'nd', 'rd'];
  const v = day % 100;
  return `${day}${s[(v - 20) % 10] ?? s[v] ?? s[0]}`;
}

/** "5 minutes ago", "yesterday", "in 3 days". */
export function relativeTime(iso: string, now = Date.now()): string {
  const rtf = new Intl.RelativeTimeFormat(LOCALE, { numeric: 'auto' });
  const minutes = Math.round((Date.parse(iso) - now) / 60_000);
  if (Math.abs(minutes) < 60) return rtf.format(minutes, 'minute');
  const hours = Math.round(minutes / 60);
  if (Math.abs(hours) < 24) return rtf.format(hours, 'hour');
  return rtf.format(Math.round(hours / 24), 'day');
}
