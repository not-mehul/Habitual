// Words for the engine's values: tiers, schedules, due dates, rust.

import { daysBetween, parts, weekday, type LocalDate } from '../domain/dates';
import { BASE_XP } from '../domain/progression';
import type { EffortTier, RustStatus, ScheduleRule, Task, TimeXPMode } from '../domain/types';
import { dayDate, monthLong, ordinal, shortDate, t, weekdayLong, weekdayShort, type MessageKey } from '../i18n';

export const TIERS: EffortTier[] = ['EASY', 'MEDIUM', 'HARD'];

const TIER_KEY: Record<EffortTier, MessageKey> = { EASY: 'tier.easy', MEDIUM: 'tier.medium', HARD: 'tier.hard' };
export const tierLabel = (tier: EffortTier) => t(TIER_KEY[tier]);
export const tierXP = (tier: EffortTier) => BASE_XP[tier];

const TIME_KEY: Record<TimeXPMode, MessageKey> = {
  DURATION_ADDITIVE: 'time.additive',
  DURATION_ONLY: 'time.only',
  SPEED_BONUS: 'time.speed',
};
export const timeModeLabel = (mode: TimeXPMode | null) => (mode ? t(TIME_KEY[mode]) : t('time.none'));

const RUST_KEY: Record<RustStatus, MessageKey> = { ACTIVE: 'rust.active', AT_RISK: 'rust.atRisk', RUSTY: 'rust.rusty' };
export const rustLabel = (status: RustStatus) => t(RUST_KEY[status]);

function dayList(days: number[]): string {
  if (days.length === 7) return t('schedule.daily');
  if (days.length === 5 && [1, 2, 3, 4, 5].every((d) => days.includes(d))) return t('schedule.weekdays');
  if (days.length === 1) return t('schedule.weekly', { day: weekdayLong(days[0]!) });
  return days.map(weekdayShort).join(', ');
}

/** "Every 14 days", "Mon, Thu", "Monthly on the 15th", "Yearly in February". */
export function ruleLabel(rule: ScheduleRule | null): string {
  if (!rule) return '';
  switch (rule.kind) {
    case 'rolling':
      return t('schedule.rolling', { count: rule.days });
    case 'daily':
      return t('schedule.daily');
    case 'weekdays':
      return dayList(rule.days);
    case 'weeks':
      return t('schedule.everyWeeks', { count: rule.interval, day: weekdayLong(rule.day) });
    case 'monthly': {
      const day = rule.day >= 31 ? t('schedule.monthEnd') : t('schedule.onThe', { day: ordinal(rule.day) });
      if (rule.interval === 12) return t('schedule.yearly', { month: monthLong(parts(rule.anchor).month), day });
      if (rule.interval === 1) return t('schedule.monthly', { day });
      return t('schedule.everyMonths', { count: rule.interval, day });
    }
  }
}

export function scheduleLabel(task: Pick<Task, 'scheduleMode' | 'scheduleRule'>): string {
  switch (task.scheduleMode) {
    case 'REPEATABLE_ANYTIME':
      return t('schedule.anytime');
    case 'ONE_OFF':
      return t('schedule.oneOff');
    default:
      return ruleLabel(task.scheduleRule);
  }
}

/** A day ahead, for a sentence: "tomorrow", "Thursday", "Mon 4 Jan". */
export function formatDay(date: LocalDate, today: LocalDate): string {
  const days = daysBetween(today, date);
  if (days === 0) return t('day.today');
  if (days === 1) return t('day.tomorrow');
  if (days > 1 && days < 7) return weekdayLong(weekday(date));
  return dayDate(date);
}

/** "Due today", "2 days overdue", "Tomorrow", "In 5 days", "Due 3 Jan". */
export function dueLabel(due: LocalDate | null, today: LocalDate): string {
  if (!due) return '';
  const days = daysBetween(today, due);
  if (days < 0) return t('due.overdue', { count: -days });
  if (days === 0) return t('due.today');
  if (days === 1) return t('due.tomorrow');
  if (days < 7) return t('due.inDays', { count: days });
  return t('due.on', { date: shortDate(due) });
}
