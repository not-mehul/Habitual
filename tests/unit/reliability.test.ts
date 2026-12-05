import { describe, expect, it } from 'vitest';
import { dayOf } from '../../src/domain/dates';
import { canSkip, canSnooze, completeTask, ledgerToday, moveDueDate, reconcile, RuleError, skipTask } from '../../src/domain/engine';
import type { HabitualDoc } from '../../src/domain/types';
import { at, started } from './fixtures';

describe('the day ends at a set hour', () => {
  it('counts the small hours for the day before', () => {
    expect(dayOf(at('2026-11-03', 1, 30), 0)).toBe('2026-11-03');
    expect(dayOf(at('2026-11-03', 1, 30), 2)).toBe('2026-11-02');
    expect(dayOf(at('2026-11-03', 2), 2)).toBe('2026-11-03');
  });

  it('logs a late completion into the day still open, and settles it after', () => {
    const fx = started('2026-11-02');
    let doc: HabitualDoc = { ...fx.doc, profile: { ...fx.doc.profile, activeDailyXPGoal: 15 }, settings: { ...fx.doc.settings, dayEndsAt: 3 } };
    const late = at('2026-11-03', 1, 30);
    doc = reconcile(doc, late).doc;
    expect(ledgerToday(doc, late)).toBe('2026-11-02');
    const done = completeTask(doc, fx.task.id, {}, late);
    expect(done.value.record.localDate).toBe('2026-11-02');
    // Once the day has ended, the 2nd is settled as a goal day.
    const next = reconcile(done.doc, at('2026-11-03', 4)).doc;
    expect(next.profile.lastEvaluatedDate).toBe('2026-11-02');
    expect(next.dailySummaries.at(-1)).toMatchObject({ date: '2026-11-02', dayOutcome: 'GOAL_MET', tasksCompleted: 1 });
  });
});

describe('skipping and snoozing', () => {
  const fixed = () => started('2026-11-02', { scheduleMode: 'FIXED', scheduleRule: { kind: 'weekdays', days: [1, 4] } }); // Mondays and Thursdays

  it('skips a due Fixed task to its next day, with no XP', () => {
    const fx = fixed();
    expect(fx.task.nextDueDate).toBe('2026-11-02');
    expect(canSkip(fx.task, '2026-11-02')).toBe(true);
    const r = skipTask(fx.doc, fx.task.id, at('2026-11-02', 10));
    expect(r.value).toBe('2026-11-02');
    expect(r.doc.tasks[0]!.nextDueDate).toBe('2026-11-05');
    expect(r.doc.completions).toHaveLength(0);
    expect(r.doc.profile.totalProfileXP).toBe(0);
  });

  it('skips an overdue Rolling task a whole interval from today', () => {
    const fx = started('2026-11-02', { scheduleMode: 'ROLLING', scheduleRule: { kind: 'rolling', days: 3 } });
    const r = skipTask(fx.doc, fx.task.id, at('2026-11-05', 10));
    expect(r.doc.tasks[0]!.nextDueDate).toBe('2026-11-08');
  });

  it('refuses to skip what is not due, or never due', () => {
    const fx = fixed();
    const later = { ...fx.doc, tasks: fx.doc.tasks.map((t) => ({ ...t, nextDueDate: '2026-11-05' })) };
    expect(() => skipTask(later, fx.task.id, at('2026-11-02'))).toThrow(RuleError);
    const anytime = started('2026-11-02');
    expect(canSkip(anytime.task, '2026-11-02')).toBe(false);
    expect(canSnooze(anytime.task)).toBe(false);
  });

  it('snoozes to a later day, and puts it back for Undo', () => {
    const fx = fixed();
    const moved = moveDueDate(fx.doc, fx.task.id, '2026-11-03');
    expect(moved.value).toBe('2026-11-02');
    expect(moved.doc.tasks[0]!.nextDueDate).toBe('2026-11-03');
    // Done on the snoozed day, it carries on from its own calendar.
    const done = completeTask(moved.doc, fx.task.id, {}, at('2026-11-03'));
    expect(done.doc.tasks[0]!.nextDueDate).toBe('2026-11-05');
    const back = moveDueDate(moved.doc, fx.task.id, moved.value!);
    expect(back.doc.tasks[0]!.nextDueDate).toBe('2026-11-02');
  });
});
