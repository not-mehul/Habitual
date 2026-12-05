// ============================================================
// The weekly review and a task's own record (not in the guide): plain
// summaries of the completion ledger and the settled days, for the
// Monday look back and the task sheet.
// ============================================================

import { addDays, addWeeks, dateRange, daysBetween, isoWeek, todayOf, weekStart, type IsoWeek, type LocalDate } from './dates';
import type { CompletionRecord, DayOutcome, HabitualDoc, RustStatus, Task } from './types';

export interface WeekReview {
  week: IsoWeek;
  from: LocalDate;
  to: LocalDate;
  xp: number;
  /** The week before's XP, for the comparison; null before the first week. */
  previousXP: number | null;
  tasks: number;
  minutes: number;
  /** Each day of the week, Monday first, as it was settled (null for a day before Habitual began). */
  days: { date: LocalDate; xp: number; outcome: DayOutcome | null }[];
  goalDays: number;
  /** Days that counted: not on vacation, and since Habitual began. */
  countedDays: number;
  bestDay: { date: LocalDate; xp: number } | null;
  /** The skills worked in most, by XP. */
  topSkills: { skillId: string; name: string; xp: number }[];
  boss: { title: string; outcome: 'DEFEATED' | 'EXPIRED' } | null;
  /** Skills that need a task now. */
  needing: { skillId: string; name: string; status: RustStatus }[];
  boostsLeft: number;
}

const live = (r: CompletionRecord) => !r.isUndone;

/** A finished week, Monday to Sunday, from the ledger and the settled days. */
export function weekReview(doc: HabitualDoc, week: IsoWeek): WeekReview {
  const from = weekStart(week);
  const to = addDays(from, 6);
  const records = doc.completions.filter((r) => live(r) && r.localDate >= from && r.localDate <= to);
  const summaries = new Map(doc.dailySummaries.map((d) => [d.date, d]));
  const xpOn = new Map<LocalDate, number>();
  for (const r of records) xpOn.set(r.localDate, (xpOn.get(r.localDate) ?? 0) + r.totalXPAwarded);

  const days = dateRange(from, to).map((date) => ({ date, xp: xpOn.get(date) ?? 0, outcome: summaries.get(date)?.dayOutcome ?? null }));
  const best = days.reduce<{ date: LocalDate; xp: number } | null>((b, d) => (d.xp > 0 && (!b || d.xp > b.xp) ? { date: d.date, xp: d.xp } : b), null);

  const bySkill = new Map<string, number>();
  for (const r of records) bySkill.set(r.skillId, (bySkill.get(r.skillId) ?? 0) + r.totalXPAwarded);
  const names = new Map(doc.skills.map((s) => [s.id, s.name]));
  const topSkills = [...bySkill]
    .sort((a, b) => b[1] - a[1])
    .slice(0, 3)
    .map(([skillId, xp]) => ({ skillId, name: names.get(skillId) ?? '', xp }));

  const prevFrom = addDays(from, -7);
  const began = doc.dailySummaries.length ? doc.dailySummaries[0]!.date : null;
  const previousXP =
    began && began <= addDays(from, -1)
      ? doc.completions.filter((r) => live(r) && r.localDate >= prevFrom && r.localDate < from).reduce((n, r) => n + r.totalXPAwarded, 0)
      : null;

  const ended = doc.bossProjectHistory.filter((b) => isoWeek(todayOf(doc, new Date(b.endedAtTimestamp))) === week);
  const lastBoss = ended.at(-1);

  return {
    week,
    from,
    to,
    xp: records.reduce((n, r) => n + r.totalXPAwarded, 0),
    previousXP,
    tasks: records.length,
    minutes: Math.round(records.reduce((n, r) => n + r.durationSecondsLogged, 0) / 60),
    days,
    goalDays: days.filter((d) => d.outcome === 'GOAL_MET').length,
    countedDays: days.filter((d) => d.outcome !== null && d.outcome !== 'VACATION').length,
    bestDay: best,
    topSkills,
    boss: lastBoss ? { title: lastBoss.taskTitleSnapshot, outcome: lastBoss.outcome } : null,
    needing: doc.skills.filter((s) => !s.isArchived && s.rustStatus !== 'ACTIVE').map((s) => ({ skillId: s.id, name: s.name, status: s.rustStatus })),
    boostsLeft: doc.profile.weeklyBoosts.remaining,
  };
}

/**
 * The week to look back on as this one starts: last week, once, if
 * something was done in it and it hasn't been seen. (A week with nothing
 * done is still there in Insights, but isn't put in front of anyone.)
 */
export function reviewDue(doc: HabitualDoc, now: Date): IsoWeek | null {
  const last = lastWeek(doc, now);
  if (!last || (doc.settings.lastReviewedWeek !== null && doc.settings.lastReviewedWeek >= last)) return null;
  const from = weekStart(last);
  const to = addDays(from, 6);
  return doc.completions.some((r) => live(r) && r.localDate >= from && r.localDate <= to) ? last : null;
}

/** Last week, if any of it was lived with Habitual (not all on vacation). */
export function lastWeek(doc: HabitualDoc, now: Date): IsoWeek | null {
  if (!doc.settings.onboarded) return null;
  const last = addWeeks(isoWeek(todayOf(doc, now)), -1);
  const from = weekStart(last);
  const to = addDays(from, 6);
  return doc.dailySummaries.some((d) => d.date >= from && d.date <= to && d.dayOutcome !== 'VACATION') ? last : null;
}

export interface TaskRecord {
  times: number;
  xp: number;
  /** Times in the last 30 days, today included. */
  recent: number;
  /** Consecutive weeks, up to this one, with the task done at least once (this week may still be open). */
  weeksInARow: number;
  /** Average and best minutes of the times it was timed; null when never. */
  averageMinutes: number | null;
  bestMinutes: number | null;
  first: LocalDate | null;
  /** The last 12 weeks, oldest first: each day and how many times the task was done. */
  calendar: { date: LocalDate; count: number }[];
}

export const CALENDAR_WEEKS = 12;

export function taskRecord(doc: HabitualDoc, task: Task, now: Date): TaskRecord {
  const today = todayOf(doc, now);
  const records = doc.completions.filter((r) => live(r) && r.taskId === task.id);
  const count = new Map<LocalDate, number>();
  for (const r of records) count.set(r.localDate, (count.get(r.localDate) ?? 0) + 1);

  const weeks = new Set(records.map((r) => isoWeek(r.localDate)));
  let week = isoWeek(today);
  if (!weeks.has(week)) week = addWeeks(week, -1);
  let weeksInARow = 0;
  while (weeks.has(week)) {
    weeksInARow++;
    week = addWeeks(week, -1);
  }

  const timed = records.filter((r) => r.timerUsed && r.durationSecondsLogged > 0).map((r) => r.durationSecondsLogged / 60);
  const start = addDays(weekStart(isoWeek(today)), -7 * (CALENDAR_WEEKS - 1));
  return {
    times: records.length,
    xp: records.reduce((n, r) => n + r.totalXPAwarded, 0),
    recent: records.filter((r) => daysBetween(r.localDate, today) < 30).length,
    weeksInARow,
    averageMinutes: timed.length ? Math.round(timed.reduce((a, b) => a + b, 0) / timed.length) : null,
    bestMinutes: timed.length ? Math.max(1, Math.round(Math.min(...timed))) : null,
    first: records[0]?.localDate ?? null,
    calendar: dateRange(start, addDays(start, 7 * CALENDAR_WEEKS - 1)).map((date) => ({ date, count: date > today ? -1 : (count.get(date) ?? 0) })),
  };
}
