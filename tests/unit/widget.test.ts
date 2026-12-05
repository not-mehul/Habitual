import { describe, expect, it } from 'vitest';
import { completeTask, createTask, settleAchievements } from '../../src/domain/engine';
import { widgetData } from '../../src/lib/widgetData';
import { closest, latest } from '../../src/lib/badges';
import { at, started, taskInput } from './fixtures';

describe('the widgets', () => {
  it('show the goal, the streak and what is due, overdue first', () => {
    const first = started('2026-11-02');
    const doc = createTask(first.doc, taskInput(first.skill.id, { title: 'Take out the bins', scheduleMode: 'ONE_OFF', startDate: '2026-11-02' }), at('2026-11-02', 9)).doc;
    const now = at('2026-11-03', 9);
    const fresh = widgetData(doc, now);
    expect(fresh.lines.xp).toBe('0');
    expect(fresh.lines.goalPercent).toBe('0');
    expect(fresh.lines.row1Title).toBe('Take out the bins');
    expect(fresh.lines.row1Id).not.toBe('');
    expect(fresh.lines.row2Id).toBe('');
    expect(fresh.lines.next).toBe('');
    expect(fresh.art.rank).toBe(1);
  });

  it('count today, and point at the badge nearest to being won', () => {
    const first = started('2026-11-02');
    const task = first.task;
    let doc = first.doc;
    const now = at('2026-11-02', 10);
    for (let i = 0; i < 3; i++) doc = completeTask(doc, task.id, {}, at('2026-11-02', 10, i)).doc;
    doc = settleAchievements(doc, now).doc;
    const { lines, art } = widgetData(doc, now);
    expect(lines.xp).toBe('45');
    expect(Number(lines.goalPercent)).toBeGreaterThan(0);
    expect(art.badge).not.toBeNull();
    expect(lines.badge).toMatch(/^Almost: /);
    expect(latest(doc).map((a) => a.id)).toContain('vol_1');
    const near = closest(doc, now, 3);
    expect(near.every((x, i) => i === 0 || near[i - 1]!.fraction >= x.fraction)).toBe(true);
    expect(near.some((x) => doc.achievements[x.badge.id])).toBe(false);
  });
});
