// ============================================================
// Check-ins (not in the guide): what Habitual says to get today's work
// done, in the app (a card on Today) and in notifications. The method is
// to be specific rather than loud: name the one task that best closes the
// gap, with its minutes and XP; say plainly what's at stake (the streak,
// when the day ends); and vary the words, so a nudge is still read on
// its thirtieth day. Everything here is pure: the words live in i18n.
// ============================================================

import { daysBetween, type LocalDate } from './dates';
import { isBossTask } from './boss';
import { onVacation } from './engine';
import { computeXP } from './progression';
import { isDue } from './schedule';
import type { EffortTier, HabitualDoc, Task } from './types';

/** Minutes a task is taken to need when it has no estimate or par. */
export const TIER_MINUTES: Record<EffortTier, number> = { EASY: 5, MEDIUM: 20, HARD: 45 };
/** Hours before the day ends when the evening's last call is made. */
export const LAST_CALL_HOURS = 3;
/** Days without a completion before a check-in welcomes someone back. */
export const COME_BACK_AFTER = 2;
/** How many wordings each kind of check-in has; one is chosen per day. */
export const VARIANTS = 3;

export type CheckInKind = 'morning' | 'progress' | 'lastCall' | 'comeBack';

export interface Suggestion {
  task: Task;
  minutes: number;
  xp: number;
  /** It alone would meet what is left of the goal. */
  meetsGoal: boolean;
}

export interface CheckIn {
  kind: CheckInKind;
  /** Which of the kind's wordings, stable for the day. */
  variant: number;
  xpLeft: number;
  goal: number;
  /** The streak that rides on today: the run through yesterday. */
  streak: number;
  freezes: number;
  /** Tasks due or overdue today, and their minutes together. */
  dueCount: number;
  dueMinutes: number;
  /** Days since the last completion, for a welcome back. */
  away: number;
  suggestion: Suggestion | null;
}

/** A task's minutes by its estimate, else its par, else its effort. */
export function taskMinutes(task: Task): number {
  const cfg = task.timeXPConfig;
  return cfg.estimatedMinutes ?? cfg.targetMinutes ?? TIER_MINUTES[task.effortTier];
}

/** The XP a task would earn done now in its usual time (no speed bonus, which needs the timer). */
export function taskXP(doc: HabitualDoc, task: Task): number {
  const cfg = task.timeXPConfig;
  return computeXP({
    effortTier: task.effortTier,
    timeMode: cfg.enabled ? cfg.mode : null,
    durationSeconds: taskMinutes(task) * 60,
    timerUsed: false,
    targetMinutes: cfg.targetMinutes,
    boosted: task.isBoostedThisWeek,
    boss: isBossTask(doc, task.id),
  }).total;
}

/** What can be done today: due, overdue, or any time. */
export function doable(doc: HabitualDoc, today: LocalDate): Task[] {
  return doc.tasks.filter(
    (t) =>
      !t.isArchived &&
      (isDue(t, today) || t.scheduleMode === 'REPEATABLE_ANYTIME' || (t.scheduleMode === 'ONE_OFF' && !t.nextDueDate)) &&
      !(t.scheduleMode !== 'REPEATABLE_ANYTIME' && t.lastCompletedDate === today),
  );
}

/**
 * The one task to suggest: work that's due comes first (it's owed
 * anyway); then whatever meets the rest of the goal in the fewest
 * minutes; else the most XP a minute. Ties go to the pinned, then the title.
 */
export function suggest(doc: HabitualDoc, today: LocalDate, xpLeft: number, among: readonly Task[] = doable(doc, today)): Suggestion | null {
  if (!among.length) return null;
  const scored = among.map((task) => {
    const minutes = taskMinutes(task);
    const xp = taskXP(doc, task);
    return { task, minutes, xp, meetsGoal: xpLeft > 0 && xp >= xpLeft, due: isDue(task, today) };
  });
  scored.sort(
    (a, b) =>
      Number(b.due) - Number(a.due) ||
      Number(b.meetsGoal) - Number(a.meetsGoal) ||
      (a.meetsGoal && b.meetsGoal ? a.minutes - b.minutes : b.xp / b.minutes - a.xp / a.minutes) ||
      a.minutes - b.minutes ||
      Number(b.task.pinned) - Number(a.task.pinned) ||
      a.task.title.localeCompare(b.task.title),
  );
  const { task, minutes, xp, meetsGoal } = scored[0]!;
  return { task, minutes, xp, meetsGoal };
}

/** A small stable hash, so a day's wording is the same each time it's shown. */
export function variantFor(key: string, count = VARIANTS): number {
  let h = 2166136261;
  for (let i = 0; i < key.length; i++) h = Math.imul(h ^ key.charCodeAt(i), 16777619);
  return (h >>> 0) % count;
}

/** Hours left in the day at `now`, when days end `endsAt` hours after midnight (the small hours belong to the day before). */
export function hoursLeft(now: Date, endsAt: number): number {
  const end = new Date(now.getFullYear(), now.getMonth(), now.getDate() + (now.getHours() < endsAt ? 0 : 1), endsAt);
  return (end.getTime() - now.getTime()) / 3_600_000;
}

/** The facts behind a check-in for `date`, the doc as it stands. */
export function dayFacts(doc: HabitualDoc, date: LocalDate) {
  const p = doc.profile;
  const live = doc.completions.filter((r) => !r.isUndone);
  const xpToday = live.filter((r) => r.localDate === date).reduce((n, r) => n + r.totalXPAwarded, 0);
  const lastDone = live.reduce<LocalDate | null>((last, r) => (last === null || r.localDate > last ? r.localDate : last), null);
  const goal = p.pendingDailyXPGoal !== null && p.pendingDailyXPGoalFrom && date >= p.pendingDailyXPGoalFrom ? p.pendingDailyXPGoal : p.activeDailyXPGoal;
  const due = doc.tasks.filter((t) => !t.isArchived && isDue(t, date) && t.lastCompletedDate !== date);
  return {
    xpToday,
    goal,
    xpLeft: Math.max(0, goal - xpToday),
    lastDone,
    away: lastDone === null ? 0 : daysBetween(lastDone, date),
    due,
    dueMinutes: due.reduce((n, t) => n + taskMinutes(t), 0),
  };
}

/**
 * The check-in for Today at `now`, or null when there's nothing worth
 * saying: no tasks, on vacation, or the goal already met.
 *
 * - Welcome back, after two or more days without a completion.
 * - Last call, in the day's last hours with a streak or some XP at stake.
 * - The morning plan, before noon with nothing done yet.
 * - A check-in on progress, otherwise, while the goal is open.
 */
export function checkIn(doc: HabitualDoc, today: LocalDate, now: Date): CheckIn | null {
  const p = doc.profile;
  if (!doc.tasks.some((t) => !t.isArchived) || onVacation(p, today)) return null;
  const f = dayFacts(doc, today);
  if (f.xpToday >= f.goal) return null;
  const streak = p.currentStreak;
  const left = hoursLeft(now, doc.settings.dayEndsAt);
  const kind: CheckInKind =
    f.xpToday === 0 && f.away >= COME_BACK_AFTER
      ? 'comeBack'
      : left <= LAST_CALL_HOURS && (streak > 0 || f.xpToday > 0)
        ? 'lastCall'
        : now.getHours() < 12 && f.xpToday === 0 && now.getHours() >= doc.settings.dayEndsAt
          ? 'morning'
          : 'progress';
  // A welcome back and the morning suggest the smallest step (of the work due,
  // in the morning); the rest, what closes the gap.
  const pool = doable(doc, today);
  const suggestion =
    kind === 'comeBack' ? smallest(doc, pool, f.xpLeft) : kind === 'morning' && f.due.length ? smallest(doc, f.due, f.xpLeft) : suggest(doc, today, f.xpLeft, pool);
  return {
    kind,
    variant: variantFor(`${kind}:${today}`),
    xpLeft: f.xpLeft,
    goal: f.goal,
    streak,
    freezes: p.tokens.streakFreezes,
    dueCount: f.due.length,
    dueMinutes: f.dueMinutes,
    away: f.away,
    suggestion,
  };
}

/** The smallest step: the quickest task on the list, for starting again. */
export function smallest(doc: HabitualDoc, pool: readonly Task[], xpLeft: number): Suggestion | null {
  const task = [...pool].sort((a, b) => taskMinutes(a) - taskMinutes(b) || a.title.localeCompare(b.title))[0];
  if (!task) return null;
  const xp = taskXP(doc, task);
  return { task, minutes: taskMinutes(task), xp, meetsGoal: xpLeft > 0 && xp >= xpLeft };
}
