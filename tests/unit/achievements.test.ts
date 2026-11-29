import { describe, expect, it } from 'vitest';
import { ACHIEVEMENTS, CATEGORIES, achievement, progressOf } from '../../src/domain/achievements';
import { addDays } from '../../src/domain/dates';
import { completeTask, createTask, reconcile, setDailyGoal, settleAchievements, undoCompletion } from '../../src/domain/engine';
import { days, facts } from '../../src/domain/facts';
import { titleInfo } from '../../src/domain/titles';
import type { HabitualDoc } from '../../src/domain/types';
import { at, started, taskInput } from './fixtures';

describe('the encyclopedia (§10)', () => {
  it('has every accomplishment in the guide’s tables', () => {
    // The guide's tables list 138 (its introduction says 134), 14 of them hidden.
    expect(ACHIEVEMENTS).toHaveLength(138);
    expect(ACHIEVEMENTS.filter((a) => a.isHidden)).toHaveLength(14);
    expect(new Set(ACHIEVEMENTS.map((a) => a.id)).size).toBe(138);
    expect(new Set(ACHIEVEMENTS.map((a) => a.category)).size).toBe(CATEGORIES.length);
    const perCategory = CATEGORIES.map((c) => ACHIEVEMENTS.filter((a) => a.category === c.key).length);
    expect(perCategory).toEqual([15, 16, 13, 11, 10, 13, 10, 10, 9, 9, 8, 14]);
  });

  it('names the titles it unlocks', () => {
    expect(achievement('stk_14')).toMatchObject({ tier: 'SILVER', rewardTitle: 'the Consistent', rewardReroll: false });
    expect(achievement('stk_90')).toMatchObject({ rewardTitle: 'Keeper of the Flame', rewardReroll: true });
    expect(titleInfo('ach_stk_14')!.name).toBe('the Consistent');
    expect(titleInfo('ach_vol_1')).toBeNull(); // no title
  });
});

/** Completes the anytime task on each day, `times` times, settling as it goes. */
function play(doc: HabitualDoc, taskId: string, from: string, n: number, times = 1, hour = 10): HabitualDoc {
  for (let i = 0; i < n; i++) {
    const day = addDays(from, i);
    doc = reconcile(doc, at(day, 8)).doc;
    for (let k = 0; k < times; k++) doc = completeTask(doc, taskId, {}, at(day, hour, k)).doc;
  }
  return doc;
}

describe('unlocking', () => {
  it('unlocks on the change that earns it, once', () => {
    const fx = started();
    let doc = fx.doc;
    doc = setDailyGoal(doc, 25, at('2026-11-02')).doc;
    doc = completeTask(doc, fx.task.id, {}, at('2026-11-02', 10)).doc;
    let r = settleAchievements(doc, at('2026-11-02', 10));
    expect(r.value.map((a) => a.id)).toEqual(['vol_1']);
    doc = completeTask(r.doc, fx.task.id, {}, at('2026-11-02', 11)).doc;
    r = settleAchievements(doc, at('2026-11-02', 11));
    expect(r.value.map((a) => a.id)).toEqual(['stk_1', 'rhy_low_1']); // 30 XP ≥ 25 today, all of it Easy
    expect(settleAchievements(r.doc, at('2026-11-02', 12)).doc).toBe(r.doc);
  });

  it('latches rewards: an undo and a redo never pay twice', () => {
    const fx = started('2026-11-02', { effortTier: 'HARD' });
    let doc = fx.doc;
    // Giant Killer pays a Re-Roll Token and a title: beat a Boss.
    doc = { ...doc, bossProjectState: { ...doc.bossProjectState, status: 'ACTIVE', activeTaskId: fx.task.id, spawnedAtTimestamp: at('2026-11-02', 9).toISOString(), firstSpawnedAtTimestamp: at('2026-11-02', 9).toISOString(), expiresAtTimestamp: at('2026-11-09', 9).toISOString() } };
    const won = completeTask(doc, fx.task.id, {}, at('2026-11-02', 10));
    const r = settleAchievements(won.doc, at('2026-11-02', 10));
    expect(r.value.map((a) => a.id)).toContain('boss_1');
    expect(r.doc.profile.tokens.rerollTokens).toBe(1);
    expect(r.doc.profile.unlockedTitleIds).toContain('ach_boss_1');
    const undone = undoCompletion(r.doc, won.value.record.id, at('2026-11-02', 11)).doc;
    const again = completeTask(undone, fx.task.id, {}, at('2026-11-02', 12)).doc;
    expect(settleAchievements(again, at('2026-11-02', 12)).doc.profile.tokens.rerollTokens).toBe(1);
  });

  it('counts streaks, weeks and rhythms from the days', () => {
    const fx = started('2026-11-02'); // a Monday
    let doc = setDailyGoal(fx.doc, 25, at('2026-11-02')).doc;
    doc = play(doc, fx.task.id, '2026-11-02', 7, 2, 6); // 30 XP a day at 6 am
    doc = reconcile(doc, at('2026-11-09', 8)).doc;
    const f = facts(doc, at('2026-11-09', 8));
    expect(f).toMatchObject({ longestStreak: 7, goalMetDays: 7, perfectWeek: true, weekendsMet: 1, lowEnergyDays: 7, dawn: 14 });
    expect(progressOf(achievement('stk_7')!, f)).toBe(7);
    expect(progressOf(achievement('rhy_dawn_25')!, f)).toBe(14);
    const unlocked = settleAchievements(doc, at('2026-11-09', 8)).value.map((a) => a.id);
    expect(unlocked).toEqual(expect.arrayContaining(['stk_1', 'stk_3', 'stk_7', 'cal_perfect_wk', 'rhy_low_1', 'vol_1']));
    expect(unlocked).not.toContain('stk_14');
  });

  it('finds the hidden feats', () => {
    const fx = started('2026-11-02');
    let doc = setDailyGoal(fx.doc, 30, at('2026-11-02')).doc;
    // Exactly 30 XP: a bullseye once the day is over.
    doc = play(doc, fx.task.id, '2026-11-02', 1, 2, 3);
    expect(facts(doc, at('2026-11-02', 12)).bullseye).toBe(false);
    doc = reconcile(doc, at('2026-11-03', 8)).doc;
    const f = facts(doc, at('2026-11-03', 8));
    expect(f).toMatchObject({ bullseye: true, threeAm: true });
    const ids = settleAchievements(doc, at('2026-11-03', 8)).value.map((a) => a.id);
    expect(ids).toEqual(expect.arrayContaining(['sec_bullseye', 'sec_3am']));
  });

  it('sees all four schedule modes in one day', () => {
    const fx = started('2026-11-02');
    let doc = fx.doc;
    const skillId = fx.skill.id;
    const modes = [
      taskInput(skillId, { title: 'Fixed', scheduleMode: 'FIXED', scheduleRule: { kind: 'daily' } }),
      taskInput(skillId, { title: 'Rolling', scheduleMode: 'ROLLING', scheduleRule: { kind: 'rolling', days: 3 } }),
      taskInput(skillId, { title: 'Once', scheduleMode: 'ONE_OFF' }),
    ];
    const ids = [fx.task.id];
    for (const m of modes) {
      const c = createTask(doc, m, at('2026-11-02'));
      doc = c.doc;
      ids.push(c.value.id);
    }
    for (const id of ids) doc = completeTask(doc, id, {}, at('2026-11-02', 11)).doc;
    expect(facts(doc, at('2026-11-02', 12)).allFourModes).toBe(true);
    expect(days(doc, at('2026-11-02', 12)).at(-1)).toMatchObject({ isToday: true, distinctTasks: 4, modes: 4 });
  });
});
