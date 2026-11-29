import { describe, expect, it } from 'vitest';
import { analytics, heatmap } from '../../src/domain/analytics';
import { addDays } from '../../src/domain/dates';
import { completeTask, reconcile, setDailyGoal } from '../../src/domain/engine';
import { days } from '../../src/domain/facts';
import type { HabitualDoc } from '../../src/domain/types';
import { at, started } from './fixtures';

const labels = { tier: (t: string) => t, mode: (m: string) => m };

function history(): HabitualDoc {
  const fx = started('2026-11-02');
  let doc = setDailyGoal(fx.doc, 30, at('2026-11-02')).doc;
  // Mon 2: 15 (below goal); Tue 3: 30 (met); Wed 4: 60 (200%); Thu 5: nothing.
  for (const [i, n] of [1, 2, 4, 0].entries()) {
    const day = addDays('2026-11-02', i);
    doc = reconcile(doc, at(day, 8)).doc;
    for (let k = 0; k < n; k++) doc = completeTask(doc, fx.task.id, {}, at(day, 9, k)).doc;
  }
  return reconcile(doc, at('2026-11-06', 8)).doc;
}

describe('analytics (§11)', () => {
  it('draws the heatmap states', () => {
    const doc = history();
    const cells = heatmap(days(doc, at('2026-11-06', 8)), '2026-11-06');
    expect(cells).toHaveLength(53 * 7);
    const state = (d: string) => cells.find((c) => c.date === d)!.state;
    expect([state('2026-11-02'), state('2026-11-03'), state('2026-11-04'), state('2026-11-05')]).toEqual(['PARTIAL', 'MET_1', 'MET_3', 'NONE']);
    expect(cells.at(-1)).toMatchObject({ date: '2026-11-08', future: true }); // this week's Sunday
  });

  it('sums the windows, shares and records', () => {
    const a = analytics(history(), at('2026-11-06', 8), labels);
    expect(a.xp).toMatchObject({ today: 0, week: 105, all: 105, thisMonth: 105 });
    expect(a.tiers.find((t) => t.key === 'EASY')).toMatchObject({ count: 7, xp: 105, share: 1 });
    expect(a.records.bestDay).toEqual({ value: 60, when: '2026-11-04' });
    expect(a.streaks).toMatchObject({ longest: 2, goalDays: 2 });
    // Goal met on 2 of the 4 finished days (today is open, so not counted yet).
    expect(a.streaks.hitRateAll).toBe(0.5);
    expect(a.topTasks[0]).toMatchObject({ value: 7 });
    expect(a.badges.total).toBe(138);
  });
});
