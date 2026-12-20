// ============================================================
// What the local notification scheduler should hold (build guide §9),
// as a pure plan: the platform layer cancels what is pending and
// schedules exactly this, whenever anything changes. Quiet hours move an
// alert to their end. The daily ones are check-ins (src/domain/checkin.ts):
// each names the task that best closes the day's gap and what rides on it.
// ============================================================

import { addDays, localDate, todayOf, type LocalDate } from './dates';
import { COME_BACK_AFTER, LAST_CALL_HOURS, dayFacts, doable, smallest, suggest, taskMinutes, taskXP, variantFor, type Suggestion } from './checkin';
import { onVacation } from './engine';
import { nextOccurrenceAfter } from './schedule';
import type { HabitualDoc } from './types';

export type PlanKind = 'dailyNudge' | 'comeBack' | 'morningPlan' | 'lastCall' | 'rustWarning' | 'taskReminder' | 'bossExpiring';

export interface PlannedNotification {
  /** Stable for the same alert, so a re-plan replaces rather than duplicates it. */
  id: number;
  kind: PlanKind;
  at: Date;
  /** For the words: the skill, task or Boss it is about, and any count. */
  subject: string;
  count?: number;
  /** The task a reminder is for, or a check-in suggests, so its buttons can act on it. */
  taskId?: string;
  /** Which of the kind's wordings, stable for the day. */
  variant?: number;
  /** The values its words use: XP to go, the streak, the suggested task and its minutes… */
  params?: Record<string, string | number>;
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
/** Days ahead the morning plan and the last call are planned: someone away hears the come-back nudges instead. */
export const CHECK_IN_DAYS = 2;
/** A last call this close to the day's nudge is left out: one is enough. */
export const LAST_CALL_GAP_MINUTES = 60;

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

const pad = (n: number) => String(n).padStart(2, '0');
const hhmm = (minutes: number) => `${pad(Math.floor((((minutes % 1440) + 1440) % 1440) / 60))}:${pad((((minutes % 1440) + 1440) % 1440) % 60)}`;

/** The words' values for a suggested task. */
const taskParams = (s: Suggestion | null): Record<string, string | number> => (s ? { task: s.task.title, minutes: s.minutes, taskXP: s.xp, meets: s.meetsGoal ? 1 : 0 } : {});

/**
 * When the last call is made: some hours before the day ends, or just
 * before quiet hours begin if those would hold it (held to the morning,
 * it would be no use).
 */
export function lastCallTime(s: HabitualDoc['settings']): string {
  const mins = (24 + s.dayEndsAt - LAST_CALL_HOURS) * 60;
  if (!s.notificationToggles.quietHours) return hhmm(mins);
  const probe = new Date(2026, 0, 1, Math.floor((mins % 1440) / 60), mins % 60);
  return inQuietHours(probe, s.quietHoursStart, s.quietHoursEnd) ? hhmm(minutesOf(s.quietHoursStart) - 30) : hhmm(mins);
}

export function planNotifications(doc: HabitualDoc, now: Date): PlannedNotification[] {
  const s = doc.settings;
  const on = s.notificationToggles;
  const p = doc.profile;
  const today = todayOf(doc, now);
  const on_ = (date: LocalDate, hhmm: string) => at(date, hhmm, s.dayEndsAt);
  const out: PlannedNotification[] = [];
  type Extra = { count?: number; taskId?: string; variant?: number; params?: Record<string, string | number> };
  const push = (kind: PlanKind, key: string, when: Date, subject: string, extra: Extra = {}, holdQuiet = true) => {
    const quiet = on.quietHours && inQuietHours(when, s.quietHoursStart, s.quietHoursEnd);
    // A check-in that quiet hours would hold past its moment is let go instead.
    if (quiet && !holdQuiet) return;
    const fire = quiet ? deferQuiet(when, s.quietHoursStart, s.quietHoursEnd) : when;
    if (fire > now) {
      const { count, taskId, variant, params } = extra;
      out.push({
        id: notificationId(`${kind}:${key}`),
        kind,
        at: fire,
        subject,
        ...(count !== undefined ? { count } : {}),
        ...(taskId ? { taskId } : {}),
        ...(variant !== undefined ? { variant } : {}),
        ...(params ? { params } : {}),
      });
    }
  };
  const today_ = dayFacts(doc, today);
  const metToday = today_.xpToday >= today_.goal;
  // The streak a day decides: today's is the run through yesterday; tomorrow's
  // is known only once today's goal is met.
  const streakOn = (i: number) => (i === 0 ? p.currentStreak : i === 1 && metToday ? p.currentStreak + 1 : 0);

  // 1. The daily nudge: today only while the goal is unmet; never on vacation days.
  //    It names the task that best closes the gap, and the streak riding on it.
  //    Some days after the last completion, a come-back nudge says so instead,
  //    with the smallest step on the list.
  if (on.dailyNudge) {
    for (let i = 0; i < NUDGE_DAYS; i++) {
      const date = addDays(today, i);
      if (onVacation(p, date)) continue;
      if (i === 0 && metToday) continue;
      const f = i === 0 ? today_ : dayFacts(doc, date);
      const away = f.away;
      const pool = doable(doc, date);
      if (COME_BACK_DAYS.includes(away)) {
        const step = smallest(doc, pool, f.goal);
        push('comeBack', date, on_(date, s.dailyNudgeTime), '', { count: away, taskId: step?.task.id, variant: variantFor(`comeBack:${date}`), params: { count: away, ...taskParams(step) } });
        continue;
      }
      const xpLeft = i === 0 ? f.xpLeft : f.goal;
      const pick = suggest(doc, date, xpLeft, pool);
      const streak = streakOn(i);
      push('dailyNudge', date, on_(date, s.dailyNudgeTime), '', {
        count: xpLeft,
        taskId: pick?.task.id,
        variant: variantFor(`dailyNudge:${date}`),
        params: { xp: xpLeft, streak, next: streak + 1, ...taskParams(pick) },
      });
    }
  }

  // 1a. The morning plan: what's due today and about how long it takes, with
  //     the quickest way in. Only on days with something due, and only while
  //     someone is around (after a quiet spell, the come-back nudges speak).
  if (on.morningPlan) {
    for (let i = 0; i < CHECK_IN_DAYS; i++) {
      const date = addDays(today, i);
      if (onVacation(p, date)) continue;
      const f = i === 0 ? today_ : dayFacts(doc, date);
      if (!f.due.length || (i === 0 && f.xpToday > 0) || (f.lastDone !== null && f.away >= COME_BACK_AFTER)) continue;
      const pick = smallest(doc, f.due, f.xpLeft);
      push('morningPlan', date, on_(date, s.morningPlanTime), '', {
        count: f.due.length,
        taskId: pick?.task.id,
        variant: variantFor(`morningPlan:${date}`),
        params: { count: f.due.length, total: f.dueMinutes, ...taskParams(pick) },
      });
    }
  }

  // 1b. The last call, in the day's last hours while the goal is open and a
  //     streak (or the XP already earned) rides on it. Never held by quiet
  //     hours, and left out when the day's nudge is just before it.
  if (on.lastCall) {
    const time = lastCallTime(s);
    const nearNudge = on.dailyNudge && Math.abs(minutesOf(time) - minutesOf(s.dailyNudgeTime)) < LAST_CALL_GAP_MINUTES;
    for (let i = 0; i < CHECK_IN_DAYS && !nearNudge; i++) {
      const date = addDays(today, i);
      if (onVacation(p, date)) continue;
      const f = i === 0 ? today_ : dayFacts(doc, date);
      const streak = streakOn(i);
      const xpLeft = i === 0 ? f.xpLeft : f.goal;
      if (xpLeft <= 0 || (streak === 0 && (i > 0 || f.xpToday === 0))) continue;
      const pick = suggest(doc, date, xpLeft, doable(doc, date));
      push(
        'lastCall',
        date,
        on_(date, time),
        '',
        {
          count: streak,
          taskId: pick?.task.id,
          variant: variantFor(`lastCall:${date}`),
          params: { streak, next: streak + 1, xp: xpLeft, earned: i === 0 ? f.xpToday : 0, freezes: p.tokens.streakFreezes, endsAt: s.dayEndsAt, ...taskParams(pick) },
        },
        false,
      );
    }
  }

  // 2. Rust warnings, on the days a skill reaches 2 and then 1 day left, counting only non-vacation days.
  if (on.rustWarnings) {
    for (const skill of doc.skills) {
      if (skill.isArchived || skill.rustStatus === 'RUSTY') continue;
      // Days left as today ends, if nothing in it is done today.
      const doneToday = doc.completions.some((r) => !r.isUndone && r.skillId === skill.id && r.localDate === today);
      const left = skill.freshnessWindowDays - (doneToday ? 0 : skill.pausedRustDaysAccrued);
      // The quickest task in it, any of them: any completion keeps a skill fresh.
      const freshener = smallest(doc, doc.tasks.filter((t) => !t.isArchived && t.skillId === skill.id), 0);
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
        push('rustWarning', `${skill.id}:${k}:${date}`, on_(date, RUST_WARNING_TIME), skill.name, { count: k, taskId: freshener?.task.id, params: { count: k, skill: skill.name, ...taskParams(freshener) } });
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
        if (date >= today)
          for (const time of task.reminderTimes) push('taskReminder', `${task.id}:${date}:${time}`, on_(date, time), task.title, { taskId: task.id, params: { task: task.title, minutes: taskMinutes(task), taskXP: taskXP(doc, task) } });
        date = rule ? nextOccurrenceAfter(rule, date < today ? addDays(today, -1) : date) : null;
      }
    }
  }

  // 4. A day's warning before the Boss runs out (the spawn alert is sent as it spawns).
  const boss = doc.bossProjectState;
  if (on.bossAlerts && boss.status === 'ACTIVE' && boss.expiresAtTimestamp) {
    const task = doc.tasks.find((t) => t.id === boss.activeTaskId);
    push('bossExpiring', boss.expiresAtTimestamp, new Date(Date.parse(boss.expiresAtTimestamp) - 24 * 3_600_000), task?.title ?? '', {
      ...(task ? { taskId: task.id, params: { task: task.title, taskXP: taskXP(doc, task) } } : {}),
    });
  }

  return out.sort((a, b) => a.at.getTime() - b.at.getTime()).slice(0, MAX_PLANNED);
}
