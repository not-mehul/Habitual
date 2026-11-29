import { describe, expect, it } from 'vitest';
import { addDays } from '../../src/domain/dates';
import { bossCandidates, bossHP, bossWeight, canReroll, drawWeighted, spawnChance } from '../../src/domain/boss';
import {
  applyBoost,
  completeTask,
  createTask,
  finishTaskTimer,
  pauseTaskTimer,
  reconcile,
  rerollBossProject,
  resumeTaskTimer,
  setTaskArchived,
  startTaskTimer,
  tightenPar,
  undoCompletion,
} from '../../src/domain/engine';
import { isLowEnergy, matchesFilter, NO_FILTER, quickPick } from '../../src/domain/filters';
import { clock, elapsedSeconds, parSuggestion, readTimer } from '../../src/domain/timer';
import type { HabitualDoc } from '../../src/domain/types';
import { at, started, taskInput } from './fixtures';

const always = () => 0;
const plus = (d: Date, seconds: number) => new Date(d.getTime() + seconds * 1000);

describe('the timer (§8.2.1)', () => {
  const speed = { effortTier: 'HARD' as const, timeXPConfig: { enabled: true, mode: 'SPEED_BONUS' as const, estimatedMinutes: 20, targetMinutes: 20 } };

  it('counts from timestamps across pauses and restarts', () => {
    const { doc, task } = started();
    const t0 = at('2026-11-02', 10);
    let d = startTaskTimer(doc, task.id, t0).doc;
    expect(elapsedSeconds(d.activeTimer!, plus(t0, 90))).toBe(90);
    d = pauseTaskTimer(d, plus(t0, 100)).doc;
    // An hour on pause adds nothing.
    expect(elapsedSeconds(d.activeTimer!, plus(t0, 3700))).toBe(100);
    d = resumeTaskTimer(d, plus(t0, 3700)).doc;
    expect(elapsedSeconds(d.activeTimer!, plus(t0, 3720))).toBe(120);
    // A clock set back never counts negative time.
    expect(elapsedSeconds(d.activeTimer!, plus(t0, -500))).toBe(100);
  });

  it('runs one at a time', () => {
    const { doc, task, skill } = started();
    const other = createTask(doc, taskInput(skill.id, { title: 'Other' }), at('2026-11-02'));
    const d = startTaskTimer(other.doc, task.id, at('2026-11-02')).doc;
    expect(() => startTaskTimer(d, other.value.id, at('2026-11-02'))).toThrow('timer-busy');
    expect(startTaskTimer(d, other.value.id, at('2026-11-02'), true).doc.activeTimer!.taskId).toBe(other.value.id);
  });

  it('earns the speed bonus when finished on the timer, and ends', () => {
    const { doc } = started('2026-11-02', speed);
    const t0 = at('2026-11-02', 10);
    const d = startTaskTimer(doc, doc.tasks[0]!.id, t0).doc;
    const r = finishTaskTimer(d, plus(t0, 10 * 60));
    expect(r.value.record).toMatchObject({ timerUsed: true, durationSecondsLogged: 600, timeXP: 35, totalXPAwarded: 105, beatTargetTime: true, hitMaxSpeedCap: true });
    expect(r.doc.activeTimer).toBeNull();
  });

  it('warns when finished too fast for a bonus', () => {
    const { doc } = started('2026-11-02', speed);
    const t0 = at('2026-11-02', 10);
    const d = startTaskTimer(doc, doc.tasks[0]!.id, t0).doc;
    const r = finishTaskTimer(d, plus(t0, 20));
    expect(r.value.record.timeXP).toBe(0);
    expect(r.events.map((e) => e.type)).toContain('tooFastForSpeedBonus');
  });

  it('reads par, bonus and overtime live', () => {
    const { doc } = started('2026-11-02', speed);
    const task = doc.tasks[0]!;
    expect(readTimer(task, 30, false, false)).toMatchObject({ kind: 'speed', tooSoon: true, bonus: 0 });
    expect(readTimer(task, 15 * 60, false, false)).toMatchObject({ remaining: 300, bonus: 18, maxBonus: 35, overtime: false });
    expect(readTimer(task, 25 * 60, false, false)).toMatchObject({ overtime: true, bonus: 0, remaining: -300 });
    const plain = started().doc.tasks[0]!;
    expect(readTimer(plain, 200 * 60, false, false)).toMatchObject({ kind: 'duration', timeXP: 360, capped: true });
    expect(clock(3909)).toBe('1:05:09');
    expect(clock(724)).toBe('12:04');
  });

  it('suggests a tighter par after three runs at the cap, once', () => {
    let { doc } = started('2026-11-02', { ...speed, scheduleMode: 'REPEATABLE_ANYTIME' });
    const id = doc.tasks[0]!.id;
    const events: string[] = [];
    for (const [i, secs] of [480, 540, 600].entries()) {
      const t0 = at('2026-11-02', 10 + i);
      doc = startTaskTimer(doc, id, t0).doc;
      const r = finishTaskTimer(doc, plus(t0, secs));
      events.push(...r.events.map((e) => e.type));
      doc = r.doc;
    }
    expect(events.filter((e) => e === 'parHint')).toHaveLength(1);
    expect(parSuggestion(doc, doc.tasks[0]!)).toBe(9);
    doc = tightenPar(doc, id, 9).doc;
    expect(doc.tasks[0]!.timeXPConfig).toMatchObject({ targetMinutes: 9, consecutiveMaxSpeedRuns: 0 });
  });
});

describe('the Energy Filter and Quick Pick (§8.2)', () => {
  it('filters by energy, due date, rust and skill', () => {
    const { doc, task, skill } = started('2026-11-02', {}, 3);
    const hard = createTask(doc, taskInput(skill.id, { title: 'Oven', effortTier: 'HARD', scheduleMode: 'ROLLING', scheduleRule: { kind: 'rolling', days: 90 } }), at('2026-11-02'));
    const d = hard.doc;
    expect(isLowEnergy(task)).toBe(true);
    expect(isLowEnergy(hard.value)).toBe(false);
    expect(matchesFilter(d, hard.value, { ...NO_FILTER, lowEnergy: true }, '2026-11-02')).toBe(false);
    expect(matchesFilter(d, hard.value, { ...NO_FILTER, dueOnly: true }, '2026-11-02')).toBe(true);
    expect(matchesFilter(d, task, { ...NO_FILTER, dueOnly: true }, '2026-11-02')).toBe(false);
    expect(matchesFilter(d, task, { ...NO_FILTER, rustRecovery: true }, '2026-11-02')).toBe(false);
    const rusty = reconcile(d, at('2026-11-06')).doc;
    expect(matchesFilter(rusty, task, { ...NO_FILTER, rustRecovery: true }, '2026-11-06')).toBe(true);
    expect(matchesFilter(d, task, { ...NO_FILTER, skillIds: ['nope'] }, '2026-11-02')).toBe(false);
  });

  it('draws in proportion to the weights, avoiding the last pick', () => {
    const { doc, task, skill } = started();
    const due = createTask(doc, taskInput(skill.id, { title: 'Due', scheduleMode: 'ROLLING', scheduleRule: { kind: 'rolling', days: 3 } }), at('2026-11-02'));
    const tasks = due.doc.tasks;
    // Weights 1 (anytime) and 1.75 (due today): a draw of 0.5 lands on the second.
    expect(quickPick(due.doc, tasks, '2026-11-02', () => 0.5)!.id).toBe(due.value.id);
    expect(quickPick(due.doc, tasks, '2026-11-02', () => 0.1)!.id).toBe(task.id);
    expect(quickPick(due.doc, tasks, '2026-11-02', () => 0.5, due.value.id)!.id).toBe(task.id);
    expect(quickPick(due.doc, [], '2026-11-02', () => 0.5)).toBeNull();
  });
});

/** A document with `n` Hard tasks, settled into its first week with the roll lost. */
function withHard(n = 2): HabitualDoc {
  let { doc } = started('2026-11-02'); // a Monday
  for (let i = 0; i < n; i++) {
    doc = createTask(doc, taskInput(doc.skills[0]!.id, { title: `Hard ${i}`, effortTier: 'HARD', scheduleMode: 'REPEATABLE_ANYTIME', subTasks: [{ id: `s${i}`, title: 'Step', isCompleted: false }] }), at('2026-11-02')).doc;
  }
  return doc;
}

describe('Boss Projects (§7)', () => {
  it('rolls on the anti-drought curve, once a week', () => {
    expect([0, 1, 2, 3, 4, 5, 9].map(spawnChance)).toEqual([0.25, 0.25, 0.25, 0.45, 0.7, 1, 1]);
    let doc = withHard();
    expect(doc.bossProjectState).toMatchObject({ lastRollWeek: '2026-W45', dryWeeksCount: 1, status: 'IDLE' });
    // The same week never rolls twice, however lucky.
    doc = reconcile(doc, at('2026-11-04'), always).doc;
    expect(doc.bossProjectState.status).toBe('IDLE');
    // Five lost weeks make the sixth certain.
    for (let w = 1; w <= 4; w++) doc = reconcile(doc, at(addDays('2026-11-02', 7 * w))).doc;
    expect(doc.bossProjectState.dryWeeksCount).toBe(5);
    doc = reconcile(doc, at('2026-12-07')).doc;
    expect(doc.bossProjectState).toMatchObject({ status: 'ACTIVE', dryWeeksCount: 0 });
  });

  it('weights neglected, overdue and rusty Hard tasks', () => {
    const doc = withHard(1);
    const task = doc.tasks[1]!;
    expect(bossWeight(doc, task, '2026-11-02')).toBe(2.5); // never done
    expect(bossWeight(doc, { ...task, nextDueDate: '2026-11-01', lastCompletedDate: '2026-11-01' }, '2026-11-02')).toBe(3);
    expect(drawWeighted(['a', 'b'], (x) => (x === 'a' ? 1 : 3), () => 0.3)).toBe('b');
  });

  it('pays 2.5× on victory, then rests two weeks', () => {
    let doc = withHard();
    doc = reconcile(doc, at('2026-11-09', 9), always).doc;
    const boss = doc.bossProjectState;
    expect(boss.status).toBe('ACTIVE');
    expect(Date.parse(boss.expiresAtTimestamp!) - Date.parse(boss.spawnedAtTimestamp!)).toBe(168 * 3600_000);
    const r = completeTask(doc, boss.activeTaskId!, {}, at('2026-11-10'));
    expect(r.value.record).toMatchObject({ wasBossProject: true, multiplierApplied: 2.5, totalXPAwarded: 175 });
    expect(r.events[0]).toMatchObject({ type: 'bossDefeated' });
    expect(r.doc.bossProjectState).toMatchObject({ status: 'COOLDOWN', cooldownUntilWeek: '2026-W48', activeTaskId: null });
    expect(r.doc.profile).toMatchObject({ currentBossWinStreak: 1, longestBossWinStreak: 1 });
    expect(r.doc.bossProjectHistory.at(-1)).toMatchObject({ outcome: 'DEFEATED', recordId: r.value.record.id });
    // Undo the same day brings the Boss back, unexpired.
    const u = undoCompletion(r.doc, r.value.record.id, at('2026-11-10', 13)).doc;
    expect(u.bossProjectState).toEqual(boss);
    expect(u.profile.currentBossWinStreak).toBe(0);
    expect(u.bossProjectHistory.at(-1)!.isUndone).toBe(true);
    // In week 48 the cooldown is over and the roll is live again.
    const later = reconcile(r.doc, at('2026-11-23'), always).doc;
    expect(later.bossProjectState.status).toBe('ACTIVE');
  });

  it('expires after 168 hours with no XP lost, and rests four weeks', () => {
    let doc = withHard();
    doc = reconcile(doc, at('2026-11-09', 9), always).doc;
    const xp = doc.profile.totalProfileXP;
    doc = { ...doc, profile: { ...doc.profile, currentBossWinStreak: 3 } };
    const r = reconcile(doc, at('2026-11-16', 9, 1));
    expect(r.events.map((e) => e.type)).toContain('bossExpired');
    expect(r.doc.bossProjectState).toMatchObject({ status: 'COOLDOWN', cooldownUntilWeek: '2026-W51' });
    expect(r.doc.profile).toMatchObject({ currentBossWinStreak: 0, totalProfileXP: xp });
    expect(r.doc.bossProjectHistory.at(-1)!.outcome).toBe('EXPIRED');
  });

  it('can be re-rolled with a token, for a fresh 168 hours', () => {
    let doc = withHard();
    doc = reconcile(doc, at('2026-11-09', 9), always).doc;
    expect(canReroll(doc)).toBe(false); // no token
    doc = { ...doc, profile: { ...doc.profile, tokens: { ...doc.profile.tokens, rerollTokens: 1 } } };
    const first = doc.bossProjectState.activeTaskId!;
    const r = rerollBossProject(doc, at('2026-11-12'), always);
    expect(r.value).not.toBe(first);
    expect(r.doc.bossProjectState).toMatchObject({ rejectedTaskIds: [first], rerollsThisBoss: 1, spawnedAtTimestamp: at('2026-11-12').toISOString() });
    expect(r.doc.profile.tokens.rerollTokens).toBe(0);
    // Only two Hard tasks: nothing left to redraw.
    const again = { ...r.doc, profile: { ...r.doc.profile, tokens: { ...r.doc.profile.tokens, rerollTokens: 1 } } };
    expect(canReroll(again)).toBe(false);
  });

  it('refunds a boost on the task it takes, and refuses boosts and archiving', () => {
    let doc = withHard(1);
    const hard = doc.tasks[1]!;
    doc = reconcile(doc, at('2026-11-09', 8)).doc; // a new week, roll lost
    doc = applyBoost(doc, hard.id, at('2026-11-09', 8)).doc;
    doc = { ...doc, bossProjectState: { ...doc.bossProjectState, lastRollWeek: '2026-W45' } };
    doc = reconcile(doc, at('2026-11-09', 9), always).doc;
    expect(doc.bossProjectState.activeTaskId).toBe(hard.id);
    expect(doc.tasks[1]!.isBoostedThisWeek).toBe(false);
    expect(doc.profile.weeklyBoosts.remaining).toBe(2);
    expect(() => applyBoost(doc, hard.id, at('2026-11-09'))).toThrow();
    expect(() => setTaskArchived(doc, hard.id, true, at('2026-11-09'))).toThrow('boss-active');
    expect(bossHP(doc.tasks[1]!)).toBe(100);
    expect(bossHP({ ...doc.tasks[1]!, subTasks: [{ id: 'a', title: 'a', isCompleted: true }, { id: 'b', title: 'b', isCompleted: false }] })).toBe(50);
  });

  it('waits for a Hard task when the roll finds none, and defers on vacation', () => {
    let { doc } = started('2026-11-02');
    doc = reconcile(doc, at('2026-11-09'), always).doc;
    expect(doc.bossProjectState).toMatchObject({ status: 'IDLE', awaitingHardTask: true });
    expect(bossCandidates(doc)).toHaveLength(0);
    doc = createTask(doc, taskInput(doc.skills[0]!.id, { title: 'Garage', effortTier: 'HARD' }), at('2026-11-09')).doc;
    doc = reconcile(doc, at('2026-11-09', 13), always).doc;
    expect(doc.bossProjectState).toMatchObject({ status: 'ACTIVE', awaitingHardTask: false });

    let v = withHard();
    v = { ...v, profile: { ...v.profile, vacation: { isActive: true, startDate: '2026-11-08', endDate: '2026-11-10' } } };
    v = reconcile(v, at('2026-11-09'), always).doc;
    expect(v.bossProjectState).toMatchObject({ status: 'IDLE', lastRollWeek: '2026-W45' });
    v = reconcile(v, at('2026-11-11'), always).doc;
    expect(v.bossProjectState).toMatchObject({ status: 'ACTIVE', lastRollWeek: '2026-W46' });
  });
});
