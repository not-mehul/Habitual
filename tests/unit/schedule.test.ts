import { describe, expect, it } from 'vitest';
import { dueDateAfterCompletion, firstOccurrence, initialDueDate, nextOccurrenceAfter, isOverdue } from '../../src/domain/schedule';
import { CATALOG, CATALOG_TASK_COUNT } from '../../src/domain/catalog';

describe('fixed schedules (§8.1)', () => {
  it('daily and weekday rules', () => {
    expect(nextOccurrenceAfter({ kind: 'daily' }, '2026-11-29')).toBe('2026-11-30');
    // Mon, Wed, Fri from Sunday 29 Nov
    expect(firstOccurrence({ kind: 'weekdays', days: [1, 3, 5] }, '2026-11-29')).toBe('2026-11-30');
    expect(nextOccurrenceAfter({ kind: 'weekdays', days: [1, 3, 5] }, '2026-11-30')).toBe('2026-12-02');
  });

  it('every N weeks from an anchor', () => {
    const rule = { kind: 'weeks' as const, interval: 2, day: 1, anchor: '2026-11-30' };
    expect(nextOccurrenceAfter(rule, '2026-11-30')).toBe('2026-12-14');
    expect(firstOccurrence(rule, '2026-12-01')).toBe('2026-12-14');
  });

  it('day of month, clamped to the month end', () => {
    const end = { kind: 'monthly' as const, day: 31, interval: 1, anchor: '2026-01-01' };
    expect(nextOccurrenceAfter(end, '2026-01-31')).toBe('2026-02-28');
    expect(nextOccurrenceAfter(end, '2028-01-31')).toBe('2028-02-29');
    expect(nextOccurrenceAfter({ kind: 'monthly', day: 15, interval: 1, anchor: '2026-01-01' }, '2026-11-15')).toBe('2026-12-15');
  });

  it('quarterly and yearly', () => {
    const yearly = { kind: 'monthly' as const, day: 1, interval: 12, anchor: '2026-02-01' };
    expect(firstOccurrence(yearly, '2026-11-29')).toBe('2027-02-01');
    expect(nextOccurrenceAfter({ kind: 'monthly', day: 10, interval: 3, anchor: '2026-01-01' }, '2026-04-10')).toBe('2026-07-10');
  });

  it('collapses missed days into one overdue task, then moves strictly past today', () => {
    const task = { scheduleMode: 'FIXED' as const, scheduleRule: { kind: 'daily' as const }, nextDueDate: '2026-11-20' };
    expect(isOverdue(task, '2026-11-29')).toBe(true);
    expect(dueDateAfterCompletion(task, '2026-11-29')).toBe('2026-11-30');
  });

  it('rolling, anytime and one-off', () => {
    expect(dueDateAfterCompletion({ scheduleMode: 'ROLLING', scheduleRule: { kind: 'rolling', days: 14 }, nextDueDate: '2026-11-01' }, '2026-11-29')).toBe('2026-12-13');
    expect(initialDueDate('REPEATABLE_ANYTIME', null, '2026-11-29')).toBeNull();
    expect(initialDueDate('ONE_OFF', null, '2026-11-29')).toBeNull();
    expect(initialDueDate('ROLLING', { kind: 'rolling', days: 3 }, '2026-11-29')).toBe('2026-11-29');
  });
});

describe('the starter catalog (§4)', () => {
  it('has the 14 domains and every task in the guide', () => {
    expect(CATALOG).toHaveLength(14);
    // The guide's tables list 120 tasks (its introduction says 126).
    expect(CATALOG_TASK_COUNT).toBe(120);
    const keys = CATALOG.flatMap((d) => d.tasks.map((t) => t.key));
    expect(new Set(keys).size).toBe(keys.length);
  });

  it('reads tiers, schedules and time modes', () => {
    const kitchen = CATALOG[0]!;
    expect(kitchen).toMatchObject({ name: 'Kitchen & Culinary', freshnessDays: 5 });
    expect(kitchen.tasks[0]).toMatchObject({ effortTier: 'EASY', scheduleMode: 'REPEATABLE_ANYTIME', timeMode: 'SPEED_BONUS', targetMinutes: 6 });
    expect(kitchen.tasks[9]).toMatchObject({ effortTier: 'HARD', scheduleMode: 'ROLLING', timeMode: 'DURATION_ADDITIVE' });
    expect(kitchen.tasks[9]!.rule('2026-11-29')).toEqual({ kind: 'rolling', days: 90 });
    const tax = CATALOG.find((d) => d.key === 'finance')!.tasks.at(-1)!;
    expect(tax.rule('2026-11-29')).toEqual({ kind: 'monthly', day: 1, interval: 12, anchor: '2026-02-01' });
  });
});
