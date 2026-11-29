// ============================================================
// The four scheduling modes (build guide §8.1). A missed FIXED task
// stays due on its first missed day, as one overdue task rather than a
// pile of copies, and completing it moves it to its next occurrence
// strictly after today.
// ============================================================

import { addDays, daysInMonth, makeDate, monthsBetween, parts, weekday, daysBetween, type LocalDate } from './dates';
import type { FixedRule, ScheduleMode, ScheduleRule, Task } from './types';

/** The day a FIXED rule falls on in a given month, clamped to the month's end. */
function monthlyDay(year: number, month: number, day: number): LocalDate {
  return makeDate(year, month, Math.min(day, daysInMonth(year, month)));
}

function occursOn(rule: FixedRule, date: LocalDate): boolean {
  switch (rule.kind) {
    case 'daily':
      return true;
    case 'weekdays':
      return rule.days.includes(weekday(date));
    case 'weeks': {
      if (weekday(date) !== rule.day) return false;
      const weeks = Math.floor(daysBetween(rule.anchor, date) / 7);
      return ((weeks % rule.interval) + rule.interval) % rule.interval === 0;
    }
    case 'monthly': {
      const { year, month } = parts(date);
      const months = monthsBetween(rule.anchor, date);
      if (((months % rule.interval) + rule.interval) % rule.interval !== 0) return false;
      return monthlyDay(year, month, rule.day) === date;
    }
  }
}

/** The first day on or after `from` that a FIXED rule falls on. */
export function firstOccurrence(rule: FixedRule, from: LocalDate): LocalDate {
  if (rule.kind === 'monthly') {
    // Step month by month: at most `interval` + 1 months to look at.
    let { year, month } = parts(from);
    for (let i = 0; i < 12 * 4 + 2; i++) {
      const candidate = monthlyDay(year, month, rule.day);
      if (candidate >= from && occursOn(rule, candidate)) return candidate;
      month++;
      if (month > 12) {
        month = 1;
        year++;
      }
    }
    return from;
  }
  if (rule.kind === 'weekdays' && rule.days.length === 0) return from;
  // Weekly rules repeat within interval × 7 days.
  const limit = rule.kind === 'weeks' ? rule.interval * 7 + 7 : 8;
  for (let i = 0; i < limit; i++) {
    const candidate = addDays(from, i);
    if (occursOn(rule, candidate)) return candidate;
  }
  return from;
}

/** The next FIXED occurrence strictly after `today`. */
export function nextOccurrenceAfter(rule: FixedRule, today: LocalDate): LocalDate {
  return firstOccurrence(rule, addDays(today, 1));
}

/** Where a new task's due date starts. */
export function initialDueDate(mode: ScheduleMode, rule: ScheduleRule | null, today: LocalDate, start?: LocalDate | null): LocalDate | null {
  switch (mode) {
    case 'REPEATABLE_ANYTIME':
      return null;
    case 'ONE_OFF':
      return start ?? null;
    case 'ROLLING':
      return start ?? today;
    case 'FIXED':
      return rule && rule.kind !== 'rolling' ? firstOccurrence(rule, start ?? today) : today;
  }
}

/** The task's due date once it has been completed today (ONE_OFF tasks archive instead). */
export function dueDateAfterCompletion(task: Pick<Task, 'scheduleMode' | 'scheduleRule' | 'nextDueDate'>, today: LocalDate): LocalDate | null {
  const rule = task.scheduleRule;
  switch (task.scheduleMode) {
    case 'FIXED':
      return rule && rule.kind !== 'rolling' ? nextOccurrenceAfter(rule, today) : task.nextDueDate;
    case 'ROLLING':
      return addDays(today, rule?.kind === 'rolling' ? Math.max(1, rule.days) : 1);
    case 'REPEATABLE_ANYTIME':
      return null;
    case 'ONE_OFF':
      return task.nextDueDate;
  }
}

export const isDue = (task: Pick<Task, 'nextDueDate'>, today: LocalDate) => task.nextDueDate !== null && task.nextDueDate <= today;
export const isOverdue = (task: Pick<Task, 'nextDueDate'>, today: LocalDate) => task.nextDueDate !== null && task.nextDueDate < today;

/** Days of the rolling interval, or the typical gap of a FIXED rule, for sorting and spreading. */
export function typicalInterval(rule: ScheduleRule | null): number {
  if (!rule) return 0;
  switch (rule.kind) {
    case 'rolling':
      return rule.days;
    case 'daily':
      return 1;
    case 'weekdays':
      return rule.days.length ? Math.round(7 / rule.days.length) : 7;
    case 'weeks':
      return rule.interval * 7;
    case 'monthly':
      return rule.interval * 30;
  }
}

/** Checks a rule from a save file or a form; returns a cleaned copy or null. */
export function cleanRule(mode: ScheduleMode, raw: unknown): ScheduleRule | null {
  if (mode === 'REPEATABLE_ANYTIME' || mode === 'ONE_OFF') return null;
  const r = raw as Partial<Record<string, unknown>> | null;
  const int = (v: unknown, lo: number, hi: number, fallback: number) => {
    const n = Math.round(Number(v));
    return Number.isFinite(n) ? Math.min(hi, Math.max(lo, n)) : fallback;
  };
  const date = (v: unknown) => (typeof v === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(v) ? v : '2026-01-05');
  if (mode === 'ROLLING') return { kind: 'rolling', days: int(r?.days, 1, 3650, 7) };
  switch (r?.kind) {
    case 'daily':
      return { kind: 'daily' };
    case 'weekdays': {
      const days = Array.isArray(r.days) ? [...new Set(r.days.map((d) => int(d, 0, 6, 0)))].sort() : [];
      return days.length ? { kind: 'weekdays', days } : { kind: 'daily' };
    }
    case 'weeks':
      return { kind: 'weeks', interval: int(r.interval, 1, 52, 1), day: int(r.day, 0, 6, 1), anchor: date(r.anchor) };
    case 'monthly':
      return { kind: 'monthly', day: int(r.day, 1, 31, 1), interval: int(r.interval, 1, 24, 1), anchor: date(r.anchor) };
    default:
      return { kind: 'daily' };
  }
}
