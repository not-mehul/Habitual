import { describe, expect, it } from 'vitest';
import { completeTask, reconcile } from '../../src/domain/engine';
import { lastWeek, reviewDue, taskRecord, weekReview } from '../../src/domain/review';
import type { HabitualDoc } from '../../src/domain/types';
import { at, started } from './fixtures';

/** Started on Monday 2 November with a 15 XP goal, the task done on the given days at noon. */
function lived(days: string[]) {
  const fx = started('2026-11-02');
  let doc: HabitualDoc = { ...fx.doc, profile: { ...fx.doc.profile, activeDailyXPGoal: 15 }, settings: { ...fx.doc.settings, onboarded: true } };
  for (const d of days) {
    doc = reconcile(doc, at(d)).doc;
    doc = completeTask(doc, fx.task.id, {}, at(d)).doc;
  }
  return { ...fx, doc };
}

describe('the week in review', () => {
  it('sums a finished week, day by day', () => {
    const { doc } = lived(['2026-11-02', '2026-11-03', '2026-11-03', '2026-11-05']);
    const settled = reconcile(doc, at('2026-11-09', 9)).doc;
    const r = weekReview(settled, '2026-W45');
    expect(r.from).toBe('2026-11-02');
    expect(r.xp).toBe(60);
    expect(r.tasks).toBe(4);
    expect(r.goalDays).toBe(3);
    expect(r.countedDays).toBe(7);
    expect(r.days.map((d) => d.outcome)).toEqual(['GOAL_MET', 'GOAL_MET', 'MISSED', 'GOAL_MET', 'MISSED', 'MISSED', 'MISSED']);
    expect(r.bestDay).toEqual({ date: '2026-11-03', xp: 30 });
    expect(r.topSkills[0]).toMatchObject({ name: 'Kitchen', xp: 60 });
    expect(r.previousXP).toBeNull();
  });

  it('is offered once the week is over, and not again once seen', () => {
    const { doc } = lived(['2026-11-02']);
    expect(reviewDue(doc, at('2026-11-05'))).toBeNull();
    const next = reconcile(doc, at('2026-11-09', 9)).doc;
    expect(reviewDue(next, at('2026-11-09', 9))).toBe('2026-W45');
    const seen = { ...next, settings: { ...next.settings, lastReviewedWeek: '2026-W45' } };
    expect(reviewDue(seen, at('2026-11-09', 9))).toBeNull();
    expect(lastWeek(seen, at('2026-11-09', 9))).toBe('2026-W45');
  });

  it("isn't put in front of anyone for a week with nothing done", () => {
    const { doc } = lived([]);
    const next = reconcile(doc, at('2026-11-09', 9)).doc;
    expect(reviewDue(next, at('2026-11-09', 9))).toBeNull();
    expect(lastWeek(next, at('2026-11-09', 9))).toBe('2026-W45');
  });

  it('compares with the week before', () => {
    const { doc } = lived(['2026-11-02', '2026-11-09', '2026-11-10']);
    const settled = reconcile(doc, at('2026-11-16', 9)).doc;
    const r = weekReview(settled, '2026-W46');
    expect(r.xp).toBe(30);
    expect(r.previousXP).toBe(15);
  });
});

describe("a task's record", () => {
  it('counts the times, the weeks in a row and a twelve-week calendar', () => {
    const { doc, task } = lived(['2026-11-02', '2026-11-03', '2026-11-10']);
    const r = taskRecord(doc, task, at('2026-11-12'));
    expect(r.times).toBe(3);
    expect(r.recent).toBe(3);
    expect(r.weeksInARow).toBe(2);
    // A week on with nothing done this week yet, last week's run still stands.
    expect(taskRecord(doc, task, at('2026-11-17')).weeksInARow).toBe(2);
    expect(taskRecord(doc, task, at('2026-11-24')).weeksInARow).toBe(0);
    expect(r.calendar).toHaveLength(84);
    expect(r.calendar.filter((d) => d.count > 0).map((d) => d.date)).toContain('2026-11-10');
    expect(r.calendar.at(-1)!.count).toBe(-1); // Sunday the 15th is still to come
    expect(r.averageMinutes).toBeNull();
  });
});
