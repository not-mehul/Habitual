import { describe, expect, it } from 'vitest';
import { applyOutsideTicks, reconcile } from '../../src/domain/engine';
import type { HabitualDoc } from '../../src/domain/types';
import { at, started } from './fixtures';

describe('ticks from the widget', () => {
  it('count for the day they were ticked, even when the app opens the next morning', () => {
    const fx = started('2026-11-02');
    const doc: HabitualDoc = { ...fx.doc, profile: { ...fx.doc.profile, activeDailyXPGoal: 15 } };
    const r = applyOutsideTicks(doc, [{ taskId: fx.task.id, at: at('2026-11-02', 23, 50) }], at('2026-11-03', 8));
    expect(r.value).toHaveLength(1);
    expect(r.value[0]!.localDate).toBe('2026-11-02');
    // Settled as the app opens, the 2nd is a goal day and the streak stands.
    const next = reconcile(r.doc, at('2026-11-03', 8)).doc;
    expect(next.dailySummaries.at(-1)).toMatchObject({ date: '2026-11-02', dayOutcome: 'GOAL_MET' });
    expect(next.profile.currentStreak).toBe(1);
  });

  it('count each tick of an any-time task, oldest first', () => {
    const fx = started('2026-11-02');
    const ticks = [
      { taskId: fx.task.id, at: at('2026-11-02', 15) },
      { taskId: fx.task.id, at: at('2026-11-02', 11) },
    ];
    const r = applyOutsideTicks(fx.doc, ticks, at('2026-11-02', 16));
    expect(r.value.map((x) => x.completedAtTimestamp)).toEqual([at('2026-11-02', 11).toISOString(), at('2026-11-02', 15).toISOString()]);
  });

  it('let go of a tick that can no longer count', () => {
    const fx = started('2026-11-02', { scheduleMode: 'ROLLING', scheduleRule: { kind: 'rolling', days: 3 } });
    const gone = applyOutsideTicks(fx.doc, [{ taskId: 'nope', at: at('2026-11-02', 10) }], at('2026-11-02', 11));
    expect(gone.value).toHaveLength(0);
    const archived: HabitualDoc = { ...fx.doc, tasks: fx.doc.tasks.map((t) => ({ ...t, isArchived: true })) };
    expect(applyOutsideTicks(archived, [{ taskId: fx.task.id, at: at('2026-11-02', 10) }], at('2026-11-02', 11)).value).toHaveLength(0);
    // A scheduled task ticked twice the same day counts once.
    const twice = applyOutsideTicks(
      fx.doc,
      [
        { taskId: fx.task.id, at: at('2026-11-02', 10) },
        { taskId: fx.task.id, at: at('2026-11-02', 10, 1) },
      ],
      at('2026-11-02', 11),
    );
    expect(twice.value).toHaveLength(1);
  });

  it('never lands in the future', () => {
    const fx = started('2026-11-02');
    const r = applyOutsideTicks(fx.doc, [{ taskId: fx.task.id, at: at('2026-11-09') }], at('2026-11-02', 12));
    expect(r.value[0]!.localDate).toBe('2026-11-02');
  });
});
