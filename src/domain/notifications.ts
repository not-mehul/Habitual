// ============================================================
// What the local notification scheduler should hold (build guide §9),
// as a pure plan: the platform layer cancels what is pending and
// schedules exactly this, whenever anything changes. Quiet hours move an
// alert to their end.
// ============================================================

import { addDays, daysBetween, localDate, todayOf, type LocalDate } from './dates';
import { onVacation } from './engine';
import { nextOccurrenceAfter } from './schedule';
import type { HabitualDoc } from './types';

export type PlanKind = 'dailyNudge' | 'comeBack' | 'rustWarning' | 'taskReminder' | 'bossExpiring';

export interface PlannedNotification {
  /** Stable for the same alert, so a re-plan replaces rather than duplicates it. */
  id: number;
  kind: PlanKind;
  at: Date;
  /** For the words: the skill, task or Boss it is about, and any count. */
  subject: string;
  count?: number;
  /** The task a reminder is for, so its Done button can complete it. */
  taskId?: string;
}

/**
 * How far ahead everything is planned. The plan is only remade while the
 * app runs, so it reaches a month ahead: someone who stops opening the
 * app still hears from it, which is when a nudge matters most. (The guide
 * plans the nudge a week ahead, §9.1.)
 */
export const PLAN_DAYS = 30;
/** Days the nudge is planned ahead. */
export const NUDGE_DAYS = PLAN_DAYS;
/** Days after the last completion on which a come-back nudge takes the place of the day's nudge. */
export const COME_BACK_DAYS: readonly number[] = [2, 4, 7, 14, 21, 28];
/** Most occurrences of one Fixed task reminded ahead. */
export const REMINDERS_PER_TASK = 8;
/** Android keeps at most 500 alarms an app; the plan stays well inside that. */
export const MAX_PLANNED = 200;
/** When rust warnings arrive on their day. */
export const RUST_WARNING_TIME = '09:00';

const minutesOf = (hhmm: string) => {
  const [h, m] = hhmm.split(':').map(Number) as [number, number];
  return h * 60 + m;
};

/**
 * A day and HH:MM as an instant on this device. When days end after
 * midnight (`endsAt` hours), a time before then is in the small hours
 * that close the day, on the next calendar date.
 */
export function at(date: LocalDate, hhmm: string, endsAt = 0): Date {
  const [y, mo, d] = date.split('-').map(Number) as [number, number, number];
  const [h, m] = hhmm.split(':').map(Number) as [number, number];
  return new Date(y, mo - 1, d + (h < endsAt ? 1 : 0), h, m);
}

/** Inside [start, end), wrapping past midnight when start is later than end. */
export function inQuietHours(when: Date, start: string, end: string): boolean {
  const t = when.getHours() * 60 + when.getMinutes();
  const s = minutesOf(start);
  const e = minutesOf(end);
  if (s === e) return false;
  return s < e ? t >= s && t < e : t >= s || t < e;
}

/** An alert inside quiet hours waits until they end (§9.5). */
export function deferQuiet(when: Date, start: string, end: string): Date {
  if (!inQuietHours(when, start, end)) return when;
  const day = localDate(when);
  const endToday = at(day, end);
  return endToday > when ? endToday : at(addDays(day, 1), end);
}

/** A small stable hash, for notification ids (positive 31-bit). */
export function notificationId(key: string): number {
  let h = 2166136261;
  for (let i = 0; i < key.length; i++) h = Math.imul(h ^ key.charCodeAt(i), 16777619);
  return (h >>> 1) || 1;
}

export function planNotifications(doc: HabitualDoc, now: Date): PlannedNotification[] {
  const s = doc.settings;
  const on = s.notificationToggles;
  const p = doc.profile;
  const today = todayOf(doc, now);
  const on_ = (date: LocalDate, hhmm: string) => at(date, hhmm, s.dayEndsAt);
  const out: PlannedNotification[] = [];
  const push = (kind: PlanKind, key: string, when: Date, subject: string, count?: number, taskId?: string) => {
    const fire = on.quietHours ? deferQuiet(when, s.quietHoursStart, s.quietHoursEnd) : when;
    if (fire > now) out.push({ id: notificationId(`${kind}:${key}`), kind, at: fire, subject, ...(count !== undefined ? { count } : {}), ...(taskId ? { taskId } : {}) });
  };

  // 1. The daily nudge: today only while the goal is unmet; never on vacation days.
  //    Some days after the last completion, a come-back nudge says so instead.
  if (on.dailyNudge) {
    const live = doc.completions.filter((r) => !r.isUndone);
    const xpToday = live.filter((r) => r.localDate === today).reduce((n, r) => n + r.totalXPAwarded, 0);
    const lastDone = live.reduce<LocalDate | null>((last, r) => (last === null || r.localDate > last ? r.localDate : last), null);
    for (let i = 0; i < NUDGE_DAYS; i++) {
      const date = addDays(today, i);
      if (onVacation(p, date)) continue;
      if (i === 0 && xpToday >= p.activeDailyXPGoal) continue;
      const away = lastDone === null ? 0 : daysBetween(lastDone, date);
      if (COME_BACK_DAYS.includes(away)) {
        push('comeBack', date, on_(date, s.dailyNudgeTime), '', away);
        continue;
      }
      const goal = p.pendingDailyXPGoal !== null && p.pendingDailyXPGoalFrom && date >= p.pendingDailyXPGoalFrom ? p.pendingDailyXPGoal : p.activeDailyXPGoal;
      push('dailyNudge', date, on_(date, s.dailyNudgeTime), '', i === 0 ? goal - xpToday : goal);
    }
  }

  // 2. Rust warnings, on the days a skill reaches 2 and then 1 day left, counting only non-vacation days.
  if (on.rustWarnings) {
    for (const skill of doc.skills) {
      if (skill.isArchived || skill.rustStatus === 'RUSTY') continue;
      // Days left as today ends, if nothing in it is done today.
      const doneToday = doc.completions.some((r) => !r.isUndone && r.skillId === skill.id && r.localDate === today);
      const left = skill.freshnessWindowDays - (doneToday ? 0 : skill.pausedRustDaysAccrued);
      for (const k of [2, 1]) {
        // Done today, the window only starts counting down after tomorrow.
        let steps = left - k + (doneToday ? 1 : 0);
        if (steps < 0) continue;
        let date = today;
        while (steps > 0 || onVacation(p, date)) {
          if (!onVacation(p, date)) steps--;
          date = addDays(date, 1);
          if (date > addDays(today, PLAN_DAYS)) break;
        }
        push('rustWarning', `${skill.id}:${k}:${date}`, on_(date, RUST_WARNING_TIME), skill.name, k);
      }
    }
  }

  // 3. Task reminders on their due date, and for a Fixed task on the
  //    occurrences after it too, so a calendar chore keeps its reminder
  //    while the app stays closed.
  if (on.taskReminders) {
    const horizon = addDays(today, PLAN_DAYS);
    for (const task of doc.tasks) {
      if (task.isArchived || !task.reminderTimes.length || !task.nextDueDate) continue;
      const rule = task.scheduleMode === 'FIXED' && task.scheduleRule && task.scheduleRule.kind !== 'rolling' ? task.scheduleRule : null;
      let date: LocalDate | null = task.nextDueDate;
      for (let n = 0; date && date <= horizon && n < REMINDERS_PER_TASK; n++) {
        if (date >= today) for (const time of task.reminderTimes) push('taskReminder', `${task.id}:${date}:${time}`, on_(date, time), task.title, undefined, task.id);
        date = rule ? nextOccurrenceAfter(rule, date < today ? addDays(today, -1) : date) : null;
      }
    }
  }

  // 4. A day's warning before the Boss runs out (the spawn alert is sent as it spawns).
  const boss = doc.bossProjectState;
  if (on.bossAlerts && boss.status === 'ACTIVE' && boss.expiresAtTimestamp) {
    const task = doc.tasks.find((t) => t.id === boss.activeTaskId);
    push('bossExpiring', boss.expiresAtTimestamp, new Date(Date.parse(boss.expiresAtTimestamp) - 24 * 3_600_000), task?.title ?? '');
  }

  return out.sort((a, b) => a.at.getTime() - b.at.getTime()).slice(0, MAX_PLANNED);
}
