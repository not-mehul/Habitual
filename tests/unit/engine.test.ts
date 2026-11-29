import { describe, expect, it } from 'vitest';
import { addDays } from '../../src/domain/dates';
import {
  addFromCatalog,
  applyBoost,
  completeTask,
  endVacation,
  reconcile,
  removeBoost,
  RuleError,
  setDailyGoal,
  startVacation,
  undoCompletion,
  createTask,
  xpOn,
  liveStreak,
  equipTitle,
  setSkillArchived,
} from '../../src/domain/engine';
import { auditTotals } from '../../src/domain/doc';
import { profileXPForLevel } from '../../src/domain/progression';
import type { HabitualDoc } from '../../src/domain/types';
import { at, started, taskInput } from './fixtures';

/** Completes the task `times` times on each date, then settles up to the day after the last. */
function play(doc: HabitualDoc, taskId: string, days: string[], times = 1): HabitualDoc {
  for (const day of days) {
    doc = reconcile(doc, at(day, 8)).doc;
    for (let i = 0; i < times; i++) doc = completeTask(doc, taskId, {}, at(day, 10, i)).doc;
  }
  return doc;
}

const range = (from: string, n: number) => Array.from({ length: n }, (_, i) => addDays(from, i));

describe('completing a task', () => {
  it('credits the skill, the profile and the ledger', () => {
    const { doc, task, skill } = started();
    const r = completeTask(doc, task.id, {}, at('2026-11-02', 10));
    expect(r.value.record).toMatchObject({ localDate: '2026-11-02', totalXPAwarded: 15, baseXP: 15, isUndone: false });
    expect(r.doc.skills.find((s) => s.id === skill.id)!.totalSkillXP).toBe(15);
    expect(r.doc.profile.totalProfileXP).toBe(15);
    expect(r.doc.profile.firstActivityDate).toBe('2026-11-02');
    expect(xpOn(r.doc, '2026-11-02')).toBe(15);
  });

  it('credits an untimed duration task with its estimate', () => {
    const { doc, task } = started('2026-11-02', {
      effortTier: 'MEDIUM',
      timeXPConfig: { enabled: true, mode: 'DURATION_ADDITIVE', estimatedMinutes: 25, targetMinutes: null },
    });
    expect(completeTask(doc, task.id, {}, at('2026-11-02')).value.record.totalXPAwarded).toBe(35 + 50);
    expect(completeTask(doc, task.id, { durationSeconds: 40 * 60 }, at('2026-11-02')).value.record.totalXPAwarded).toBe(35 + 80);
  });

  it('advances a rolling task, archives a one-off, and resets a recurring checklist', () => {
    const subTasks = [{ id: 'a', title: 'Shelves', isCompleted: true }];
    const rolling = started('2026-11-02', { scheduleMode: 'ROLLING', scheduleRule: { kind: 'rolling', days: 7 }, subTasks });
    const done = completeTask(rolling.doc, rolling.task.id, {}, at('2026-11-02')).doc.tasks[0]!;
    expect(done.nextDueDate).toBe('2026-11-09');
    expect(done.subTasks[0]!.isCompleted).toBe(false);
    const once = started('2026-11-02', { scheduleMode: 'ONE_OFF' });
    expect(completeTask(once.doc, once.task.id, {}, at('2026-11-02')).doc.tasks[0]!.isArchived).toBe(true);
  });

  it('levels up and unlocks rank titles, with their tokens, once', () => {
    const fx = started('2026-11-02', { effortTier: 'HARD' });
    let doc = fx.doc;
    const task = fx.task;
    // Rank IV at Level 10 brings a Re-Roll Token and a third weekly boost.
    doc = { ...doc, profile: { ...doc.profile, totalProfileXP: profileXPForLevel(10) - 10 } };
    const r = completeTask(doc, task.id, {}, at('2026-11-02'));
    const types = r.events.map((e) => e.type);
    expect(types).toContain('levelUp');
    expect(types).toContain('rankUp');
    expect(r.doc.profile.highestRankReached).toBe(4);
    expect(r.doc.profile.tokens.rerollTokens).toBe(1);
    expect(r.doc.profile.unlockedTitleIds).toEqual(['rank_1', 'rank_2', 'rank_3', 'rank_4']);
    expect(r.doc.profile.weeklyBoosts.remaining).toBe(3);
    // Undo drops the level; doing it again doesn't pay twice.
    const undone = undoCompletion(r.doc, r.value.record.id, at('2026-11-02', 13)).doc;
    const again = completeTask(undone, task.id, {}, at('2026-11-02', 14)).doc;
    expect(again.profile.tokens.rerollTokens).toBe(1);
    expect(again.profile.weeklyBoosts.remaining).toBe(3);
    expect(equipTitle(again, 'rank_4', at('2026-11-02')).doc.profile.equippedTitleId).toBe('rank_4');
    expect(() => equipTitle(again, 'rank_9', at('2026-11-02'))).toThrow(RuleError);
  });
});

describe('same-day undo (§8.3)', () => {
  it('reverses XP and restores the task exactly', () => {
    const { doc, task } = started('2026-11-02', { scheduleMode: 'ROLLING', scheduleRule: { kind: 'rolling', days: 7 } });
    const r = completeTask(doc, task.id, {}, at('2026-11-02', 10));
    const u = undoCompletion(r.doc, r.value.record.id, at('2026-11-02', 11)).doc;
    expect(u.profile.totalProfileXP).toBe(0);
    expect(u.skills[0]!.totalSkillXP).toBe(0);
    expect(u.tasks[0]!.nextDueDate).toBe('2026-11-02');
    expect(u.tasks[0]!.lastCompletedDate).toBeNull();
    expect(u.completions[0]!.isUndone).toBe(true);
    expect(u.profile.firstActivityDate).toBeNull();
  });

  it('is only possible on the same day', () => {
    const { doc, task } = started();
    const r = completeTask(doc, task.id, {}, at('2026-11-02', 10));
    expect(() => undoCompletion(r.doc, r.value.record.id, at('2026-11-03', 1))).toThrow('not-today');
  });

  it('restores the state before the right completion when several are undone', () => {
    const { doc, task } = started('2026-11-02', { scheduleMode: 'ROLLING', scheduleRule: { kind: 'rolling', days: 7 } });
    const a = completeTask(doc, task.id, {}, at('2026-11-02', 10));
    const b = completeTask(a.doc, task.id, {}, at('2026-11-02', 11));
    // Undo the first while the second stands: the task stays as the second left it.
    const u1 = undoCompletion(b.doc, a.value.record.id, at('2026-11-02', 12)).doc;
    expect(u1.tasks[0]!.nextDueDate).toBe('2026-11-09');
    const u2 = undoCompletion(u1, b.value.record.id, at('2026-11-02', 13)).doc;
    expect(u2.tasks[0]!.nextDueDate).toBe('2026-11-02');
    expect(u2.profile.totalProfileXP).toBe(0);
  });

  it('brings the rust back when no other completion cleared it today', () => {
    const fx = started('2026-11-01', {}, 3);
    let doc = fx.doc;
    const task = fx.task;
    doc = reconcile(doc, at('2026-11-05')).doc;
    expect(doc.skills[0]!.rustStatus).toBe('RUSTY');
    const a = completeTask(doc, task.id, {}, at('2026-11-05', 10));
    expect(a.value.record.clearedSkillRust).toBe(true);
    expect(a.doc.profile.stats.rustRecoveries).toBe(1);
    const b = completeTask(a.doc, task.id, {}, at('2026-11-05', 11));
    // Undo the one that cleared it: the other still did, and keeps the credit.
    const u1 = undoCompletion(b.doc, a.value.record.id, at('2026-11-05', 12)).doc;
    expect(u1.skills[0]!.rustStatus).toBe('ACTIVE');
    expect(u1.profile.stats.rustRecoveries).toBe(1);
    const u2 = undoCompletion(u1, b.value.record.id, at('2026-11-05', 13)).doc;
    expect(u2.skills[0]!.rustStatus).toBe('RUSTY');
    expect(u2.profile.stats.rustRecoveries).toBe(0);
  });
});

describe('the day-boundary reconciler (§6.1)', () => {
  it('grows the streak on goal-met days and breaks it on a missed one', () => {
    const fx = started('2026-11-02');
    let doc = fx.doc;
    const task = fx.task;
    doc = setDailyGoal(doc, 30, at('2026-11-02')).doc; // before the first completion: at once
    expect(doc.profile.activeDailyXPGoal).toBe(30);
    doc = play(doc, task.id, range('2026-11-02', 5), 2);
    doc = reconcile(doc, at('2026-11-07')).doc;
    expect(doc.profile.currentStreak).toBe(5);
    expect(doc.profile.tokens.streakFreezes).toBe(1); // the first 3-day streak
    expect(liveStreak(doc, at('2026-11-07'))).toBe(5);
    doc = completeTask(doc, task.id, {}, at('2026-11-07')).doc; // 15 XP: short of 30
    // A missed day with a freeze in hand is frozen, not broken.
    doc = reconcile(doc, at('2026-11-08')).doc;
    expect(doc.profile.currentStreak).toBe(5);
    expect(doc.profile.tokens.streakFreezes).toBe(0);
    expect(doc.dailySummaries.at(-1)).toMatchObject({ date: '2026-11-07', dayOutcome: 'STREAK_FROZEN', xpEarned: 15, dailyGoalTarget: 30 });
    doc = reconcile(doc, at('2026-11-09')).doc;
    expect(doc.profile.currentStreak).toBe(0);
    expect(doc.profile.longestStreak).toBe(5);
    expect(doc.dailySummaries.at(-1)!.dayOutcome).toBe('MISSED');
  });

  it('settles a 5-day, a 30-day and a 365-day absence day by day', () => {
    for (const gap of [5, 30, 365]) {
      const fx = started('2026-11-02', {}, 10);
      let doc = fx.doc;
      const task = fx.task;
      doc = completeTask(doc, task.id, {}, at('2026-11-02')).doc;
      const back = addDays('2026-11-02', gap + 1);
      doc = reconcile(doc, at(back)).doc;
      expect(doc.dailySummaries).toHaveLength(gap + 1);
      expect(doc.profile.lastEvaluatedDate).toBe(addDays(back, -1));
      expect(doc.skills[0]!.pausedRustDaysAccrued).toBe(gap);
      expect(doc.skills[0]!.rustStatus).toBe(gap >= 10 ? 'RUSTY' : 'ACTIVE');
      // Settling again changes nothing.
      expect(reconcile(doc, at(back, 18)).doc).toBe(doc);
    }
  });

  it('turns skills At Risk, then Rusty, and counts zero-rust days', () => {
    let { doc } = started('2026-11-02', {}, 5);
    doc = reconcile(doc, at('2026-11-05')).doc; // 3 days without: 2 left
    expect(doc.skills[0]!.rustStatus).toBe('AT_RISK');
    expect(doc.profile.currentZeroRustStreak).toBe(3);
    doc = reconcile(doc, at('2026-11-07')).doc; // 5 days without
    expect(doc.skills[0]!.rustStatus).toBe('RUSTY');
    expect(doc.profile.currentZeroRustStreak).toBe(0);
    expect(doc.profile.longestZeroRustStreak).toBe(4);
  });

  it('grants freezes and vacation days at the streak milestones, overflowing into XP', () => {
    const fx = started('2026-11-02');
    let doc = fx.doc;
    const task = fx.task;
    doc = setDailyGoal(doc, 25, at('2026-11-02')).doc;
    doc = play(doc, task.id, range('2026-11-02', 30), 2);
    doc = reconcile(doc, at('2026-12-02')).doc;
    const p = doc.profile;
    expect(p.currentStreak).toBe(30);
    // Freezes at 3, 7, 14, 21, 28: capped at 3, two overflowed at 100 XP each.
    expect(p.tokens.streakFreezes).toBe(3);
    // Vacation days: 1 at 14, 1 at 28, 2 at 30.
    expect(p.tokens.vacationDays).toBe(4);
    expect(p.bonusXP).toBe(200);
    expect(p.stats).toMatchObject({ streakFreezesEarned: 5, vacationDaysEarned: 4, overflowXP: 200, overflowCount: 2 });
    expect(auditTotals(doc)).toBe(doc);
  });

  it('applies a goal changed mid-day only from the next day', () => {
    const fx = started('2026-11-02');
    let doc = fx.doc;
    const task = fx.task;
    doc = completeTask(doc, task.id, {}, at('2026-11-02', 10)).doc;
    const set = setDailyGoal(doc, 300, at('2026-11-02', 11));
    expect(set.value).toBe('tomorrow');
    expect(set.doc.profile).toMatchObject({ activeDailyXPGoal: 150, pendingDailyXPGoal: 300, pendingDailyXPGoalFrom: '2026-11-03' });
    doc = reconcile(set.doc, at('2026-11-04')).doc;
    expect(doc.dailySummaries.map((s) => s.dailyGoalTarget)).toEqual([150, 300]);
    expect(doc.profile.activeDailyXPGoal).toBe(300);
    expect(doc.profile.pendingDailyXPGoal).toBeNull();
  });
});

describe('vacation mode (§6.3)', () => {
  function withDays(n: number) {
    const s = started('2026-11-02', {}, 3);
    return { ...s, doc: { ...s.doc, profile: { ...s.doc.profile, tokens: { ...s.doc.profile.tokens, vacationDays: n } } } };
  }

  it('protects the streak and pauses rust', () => {
    let { doc } = withDays(5);
    doc = { ...doc, profile: { ...doc.profile, currentStreak: 10 } };
    doc = startVacation(doc, '2026-11-02', 3, at('2026-11-02')).doc;
    expect(doc.profile.tokens.vacationDays).toBe(2);
    doc = reconcile(doc, at('2026-11-05')).doc;
    expect(doc.dailySummaries.map((s) => s.dayOutcome)).toEqual(['VACATION', 'VACATION', 'VACATION']);
    expect(doc.profile.currentStreak).toBe(10);
    expect(doc.skills[0]!.pausedRustDaysAccrued).toBe(0);
    expect(doc.profile.vacation.isActive).toBe(false);
  });

  it('refunds the full days still ahead when ended early, and keeps today', () => {
    let { doc } = withDays(5);
    doc = startVacation(doc, '2026-11-02', 5, at('2026-11-02')).doc;
    const ended = endVacation(doc, at('2026-11-03'));
    expect(ended.value).toBe(3); // the 4th, 5th and 6th
    expect(ended.doc.profile.tokens.vacationDays).toBe(3);
    expect(ended.doc.profile.vacation).toMatchObject({ isActive: true, endDate: '2026-11-03' });
    // One not yet started refunds whole.
    const later = startVacation(withDays(4).doc, '2026-11-10', 4, at('2026-11-02')).doc;
    expect(endVacation(later, at('2026-11-02')).doc.profile).toMatchObject({ tokens: { vacationDays: 4 }, vacation: { isActive: false } });
  });

  it('refuses more days than are held, or a start in the past', () => {
    const { doc } = withDays(2);
    expect(() => startVacation(doc, '2026-11-02', 3, at('2026-11-02'))).toThrow('vacation-days');
    expect(() => startVacation(doc, '2026-11-01', 1, at('2026-11-02'))).toThrow('vacation-start');
  });
});

describe('weekly boosts (§5.3)', () => {
  it('spends a slot, pays 1.75×, and refunds when removed', () => {
    const fx = started('2026-11-02', { effortTier: 'MEDIUM' });
    let doc = fx.doc;
    const task = fx.task;
    expect(doc.profile.weeklyBoosts.remaining).toBe(2);
    doc = applyBoost(doc, task.id, at('2026-11-02')).doc;
    expect(doc.profile.weeklyBoosts.remaining).toBe(1);
    expect(removeBoost(doc, task.id, at('2026-11-02')).doc.profile.weeklyBoosts.remaining).toBe(2);
    const r = completeTask(doc, task.id, {}, at('2026-11-02'));
    expect(r.value.record).toMatchObject({ wasBoosted: true, multiplierApplied: 1.75, totalXPAwarded: 61 });
    expect(r.doc.tasks[0]!.isBoostedThisWeek).toBe(false);
    // Undo puts the boost back on the task.
    expect(undoCompletion(r.doc, r.value.record.id, at('2026-11-02', 13)).doc.tasks[0]!.isBoostedThisWeek).toBe(true);
  });

  it('runs out, and refills on Monday with unused flags cleared', () => {
    const fx = started('2026-11-04'); // a Wednesday
    let doc = fx.doc;
    const task = fx.task;
    const second = createTask(doc, taskInput(doc.skills[0]!.id, { title: 'Two' }), at('2026-11-04'));
    const third = createTask(second.doc, taskInput(doc.skills[0]!.id, { title: 'Three' }), at('2026-11-04'));
    doc = applyBoost(third.doc, task.id, at('2026-11-04')).doc;
    doc = applyBoost(doc, second.value.id, at('2026-11-04')).doc;
    expect(() => applyBoost(doc, third.value.id, at('2026-11-04'))).toThrow('no-boosts');
    doc = reconcile(doc, at('2026-11-09')).doc; // Monday
    expect(doc.profile.weeklyBoosts.remaining).toBe(2);
    expect(doc.tasks.some((t) => t.isBoostedThisWeek)).toBe(false);
  });

  it("can't go on a Rusty skill, and comes off when the skill rusts", () => {
    const fx = started('2026-11-02', {}, 3);
    let doc = fx.doc;
    const task = fx.task;
    doc = applyBoost(doc, task.id, at('2026-11-02')).doc;
    doc = reconcile(doc, at('2026-11-05')).doc;
    expect(doc.skills[0]!.rustStatus).toBe('RUSTY');
    expect(doc.tasks[0]!.isBoostedThisWeek).toBe(false);
    expect(doc.profile.weeklyBoosts.remaining).toBe(2); // refunded within the week
    expect(() => applyBoost(doc, task.id, at('2026-11-05'))).toThrow('rusty');
  });

  it('is refunded when a skill is archived', () => {
    const fx = started('2026-11-02');
    let doc = fx.doc;
    const task = fx.task;
    doc = applyBoost(doc, task.id, at('2026-11-02')).doc;
    doc = setSkillArchived(doc, doc.skills[0]!.id, true, at('2026-11-02')).doc;
    expect(doc.profile.weeklyBoosts.remaining).toBe(2);
    expect(() => completeTask(doc, task.id, {}, at('2026-11-02'))).toThrow('archived');
  });
});

describe('the catalog', () => {
  it('adds chosen tasks under their domain skills, once', () => {
    let { doc } = started('2026-11-02');
    const keys = ['kitchen.wipe-down-counters-and-stovetop', 'kitchen.deep-clean-oven-and-range-hood', 'laundry.wash-bath-towels-and-kitchen-linens'];
    const r = addFromCatalog(doc, keys, at('2026-11-02'));
    expect(r.value).toEqual({ skills: 2, tasks: 3 });
    doc = r.doc;
    expect(doc.skills.map((s) => s.name)).toEqual(['Kitchen', 'Kitchen & Culinary', 'Laundry & Wardrobe']);
    const oven = doc.tasks.find((t) => t.catalogKey === keys[1])!;
    expect(oven.nextDueDate! >= '2026-11-02' && oven.nextDueDate! < '2027-01-31').toBe(true);
    expect(addFromCatalog(doc, keys, at('2026-11-02')).value).toEqual({ skills: 0, tasks: 0 });
  });
});
