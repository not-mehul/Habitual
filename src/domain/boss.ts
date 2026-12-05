// ============================================================
// The offline Boss Project engine (build guide §7): a weekly roll on an
// anti-drought curve, a weighted draw of neglected Hard tasks, a
// 168-hour window, victory and expiry cooldowns, and Re-Roll Tokens.
// Randomness is passed in, so every path is tested with a fixed draw.
// ============================================================

import { addWeeks, isoWeek, todayOf, daysBetween, type LocalDate } from './dates';
import { newId } from './doc';
import type { BossProjectHistoryEntry, BossProjectState, HabitualDoc, Task } from './types';

export type Random = () => number;

export const BOSS_HOURS = 168;
const HOUR_MS = 3_600_000;
export const VICTORY_COOLDOWN_WEEKS = 2;
export const EXPIRY_COOLDOWN_WEEKS = 4;

/** P_spawn by dry weeks: 25% for the first three, then 45%, 70%, and certain. */
export function spawnChance(dryWeeks: number): number {
  if (dryWeeks <= 2) return 0.25;
  if (dryWeeks === 3) return 0.45;
  if (dryWeeks === 4) return 0.7;
  return 1;
}

/** Non-archived Hard tasks in live skills, less those re-rolled away this cycle. */
export function bossCandidates(doc: HabitualDoc, exclude: readonly string[] = doc.bossProjectState.rejectedTaskIds): Task[] {
  const live = new Set(doc.skills.filter((s) => !s.isArchived).map((s) => s.id));
  const of = (tier: Task['effortTier']) => doc.tasks.filter((t) => t.effortTier === tier && !t.isArchived && live.has(t.skillId) && !exclude.includes(t.id));
  const hard = of('HARD');
  // The guide's optional fallback (§7.2), when the person turns it on: Medium tasks, only while there's no Hard one.
  return hard.length || !doc.settings.bossMediumFallback ? hard : of('MEDIUM');
}

/** w_i: neglected chores weigh more (§7.2 step 3). */
export function bossWeight(doc: HabitualDoc, task: Task, today: LocalDate): number {
  let w = 1;
  if (task.nextDueDate !== null && task.nextDueDate < today) w += 2;
  if (task.lastCompletedDate === null || daysBetween(task.lastCompletedDate, today) >= 21) w += 1.5;
  const skill = doc.skills.find((s) => s.id === task.skillId);
  if (skill && skill.rustStatus !== 'ACTIVE') w += 1;
  return w;
}

/** Picks one task in proportion to its weight; null when there are none. */
export function drawWeighted<T>(items: readonly T[], weight: (item: T) => number, random: Random): T | null {
  const weights = items.map(weight);
  const total = weights.reduce((a, b) => a + b, 0);
  if (!items.length || total <= 0) return null;
  let u = random() * total;
  for (let i = 0; i < items.length; i++) {
    u -= weights[i]!;
    if (u < 0) return items[i]!;
  }
  return items.at(-1)!;
}

export function isBossTask(doc: HabitualDoc, taskId: string): boolean {
  return doc.bossProjectState.status === 'ACTIVE' && doc.bossProjectState.activeTaskId === taskId;
}

/** Seconds left on the active Boss, 0 once it has run out. */
export function bossSecondsLeft(state: BossProjectState, now: Date): number {
  if (state.status !== 'ACTIVE' || !state.expiresAtTimestamp) return 0;
  return Math.max(0, Math.round((Date.parse(state.expiresAtTimestamp) - now.getTime()) / 1000));
}

/** Boss HP: the share of its checklist still undone (100 with no checklist). */
export function bossHP(task: Task): number {
  const n = task.subTasks.length;
  if (!n) return 100;
  return Math.round((1 - task.subTasks.filter((s) => s.isCompleted).length / n) * 100);
}

export type BossEvent =
  | { type: 'bossSpawned'; taskId: string; refundedBoost: boolean }
  | { type: 'bossAwaitingHardTask' }
  | { type: 'bossExpired'; taskId: string }
  | { type: 'bossRerolled'; taskId: string };

/** Makes `task` the Boss Project from `now`, refunding a boost it carried (§3.1, §7.2 step 4). */
function activate(doc: HabitualDoc, task: Task, now: Date, first: boolean, events: BossEvent[]): HabitualDoc {
  const week = isoWeek(todayOf(doc, now));
  const refund = task.isBoostedThisWeek && task.boostWeek === week;
  const p = doc.profile;
  const state: BossProjectState = {
    ...doc.bossProjectState,
    status: 'ACTIVE',
    activeTaskId: task.id,
    firstSpawnedAtTimestamp: first ? now.toISOString() : (doc.bossProjectState.firstSpawnedAtTimestamp ?? now.toISOString()),
    spawnedAtTimestamp: now.toISOString(),
    expiresAtTimestamp: new Date(now.getTime() + BOSS_HOURS * HOUR_MS).toISOString(),
    awaitingHardTask: false,
    rerollsThisBoss: first ? 0 : doc.bossProjectState.rerollsThisBoss,
  };
  events.push({ type: 'bossSpawned', taskId: task.id, refundedBoost: task.isBoostedThisWeek });
  return {
    ...doc,
    bossProjectState: state,
    tasks: task.isBoostedThisWeek ? doc.tasks.map((t) => (t.id === task.id ? { ...t, isBoostedThisWeek: false, boostWeek: null } : t)) : doc.tasks,
    profile: refund ? { ...p, weeklyBoosts: { ...p.weeklyBoosts, remaining: p.weeklyBoosts.remaining + 1 } } : p,
  };
}

/** Draws and activates a Boss, or waits for a Hard task if there is none. */
function spawn(doc: HabitualDoc, now: Date, random: Random, events: BossEvent[]): HabitualDoc {
  const today = todayOf(doc, now);
  const pick = drawWeighted(bossCandidates(doc), (t) => bossWeight(doc, t, today), random);
  if (!pick) {
    events.push({ type: 'bossAwaitingHardTask' });
    return { ...doc, bossProjectState: { ...doc.bossProjectState, awaitingHardTask: true } };
  }
  return activate(doc, pick, now, true, events);
}

function history(doc: HabitualDoc, entry: Omit<BossProjectHistoryEntry, 'id' | 'isUndone' | 'taskTitleSnapshot'>): BossProjectHistoryEntry {
  return {
    id: newId(),
    taskTitleSnapshot: doc.tasks.find((t) => t.id === entry.taskId)?.title ?? '',
    isUndone: false,
    ...entry,
  };
}

/**
 * The Boss checks of each settling (§6.1 current-day checks, §7.1):
 * an expired Boss ends, a waiting spawn takes a new Hard task, and a new
 * ISO week rolls for a spawn.
 */
export function settleBoss(doc: HabitualDoc, now: Date, random: Random, onVacation: boolean): { doc: HabitualDoc; events: BossEvent[] } {
  const events: BossEvent[] = [];
  let next = doc;
  let state = next.bossProjectState;
  const week = isoWeek(todayOf(doc, now));

  // An unbeaten Boss runs out: no XP is lost, the hunt streak ends, a month's rest.
  if (state.status === 'ACTIVE' && state.expiresAtTimestamp && now.getTime() >= Date.parse(state.expiresAtTimestamp)) {
    const expiredWeek = isoWeek(todayOf(doc, new Date(state.expiresAtTimestamp)));
    const taskId = state.activeTaskId ?? '';
    next = {
      ...next,
      bossProjectHistory: [
        ...next.bossProjectHistory,
        history(next, {
          taskId,
          spawnedAtTimestamp: state.firstSpawnedAtTimestamp ?? state.spawnedAtTimestamp ?? '',
          expiresAtTimestamp: state.expiresAtTimestamp,
          endedAtTimestamp: state.expiresAtTimestamp,
          outcome: 'EXPIRED',
          rerollsUsed: state.rerollsThisBoss,
          recordId: null,
        }),
      ],
      profile: { ...next.profile, currentBossWinStreak: 0 },
    };
    state = {
      ...state,
      status: 'COOLDOWN',
      activeTaskId: null,
      cooldownUntilWeek: addWeeks(expiredWeek, EXPIRY_COOLDOWN_WEEKS),
      rejectedTaskIds: [],
      rerollsThisBoss: 0,
    };
    next = { ...next, bossProjectState: state };
    events.push({ type: 'bossExpired', taskId });
  }

  if (state.status === 'COOLDOWN' && state.cooldownUntilWeek && week >= state.cooldownUntilWeek) {
    state = { ...state, status: 'IDLE', cooldownUntilWeek: null };
    next = { ...next, bossProjectState: state };
  }

  // A spawn that rolled with no Hard task in sight takes the first one made.
  if (state.status === 'IDLE' && state.awaitingHardTask && !onVacation && bossCandidates(next).length) {
    next = spawn(next, now, random, events);
    state = next.bossProjectState;
  }

  // The weekly roll, deferred while on vacation.
  if (state.lastRollWeek !== week && !onVacation) {
    state = { ...state, lastRollWeek: week };
    next = { ...next, bossProjectState: state };
    if (state.status === 'IDLE' && !state.awaitingHardTask) {
      if (random() < spawnChance(state.dryWeeksCount)) {
        next = { ...next, bossProjectState: { ...state, dryWeeksCount: 0 } };
        next = spawn(next, now, random, events);
      } else {
        next = { ...next, bossProjectState: { ...state, dryWeeksCount: state.dryWeeksCount + 1 } };
      }
    }
  }
  return { doc: next, events };
}

/**
 * The Boss was beaten by `recordId`: two weeks' rest, the hunt streak
 * grows. Called from completeTask, which applies the 2.5× multiplier.
 */
export function defeatBoss(doc: HabitualDoc, recordId: string, now: Date): HabitualDoc {
  const state = doc.bossProjectState;
  const streak = doc.profile.currentBossWinStreak + 1;
  return {
    ...doc,
    bossProjectState: {
      ...state,
      status: 'COOLDOWN',
      activeTaskId: null,
      cooldownUntilWeek: addWeeks(isoWeek(todayOf(doc, now)), VICTORY_COOLDOWN_WEEKS),
      rejectedTaskIds: [],
      rerollsThisBoss: 0,
    },
    bossProjectHistory: [
      ...doc.bossProjectHistory,
      history(doc, {
        taskId: state.activeTaskId ?? '',
        spawnedAtTimestamp: state.firstSpawnedAtTimestamp ?? state.spawnedAtTimestamp ?? '',
        expiresAtTimestamp: state.expiresAtTimestamp ?? now.toISOString(),
        endedAtTimestamp: now.toISOString(),
        outcome: 'DEFEATED',
        rerollsUsed: state.rerollsThisBoss,
        recordId,
      }),
    ],
    profile: { ...doc.profile, currentBossWinStreak: streak, longestBossWinStreak: Math.max(doc.profile.longestBossWinStreak, streak) },
  };
}

/** Whether a Re-Roll can be spent now (§7.3). */
export function canReroll(doc: HabitualDoc): boolean {
  const state = doc.bossProjectState;
  if (state.status !== 'ACTIVE' || !state.activeTaskId || doc.profile.tokens.rerollTokens < 1) return false;
  return bossCandidates(doc, [...state.rejectedTaskIds, state.activeTaskId]).length > 0;
}

/** Spends a Re-Roll Token: the current Boss is set aside and another Hard task drawn, with a fresh 168 hours. */
export function rerollBoss(doc: HabitualDoc, now: Date, random: Random): { doc: HabitualDoc; events: BossEvent[] } | null {
  if (!canReroll(doc)) return null;
  const state = doc.bossProjectState;
  const rejected = [...state.rejectedTaskIds, state.activeTaskId!];
  const today = todayOf(doc, now);
  const withRejected: HabitualDoc = {
    ...doc,
    bossProjectState: { ...state, rejectedTaskIds: rejected, rerollsThisBoss: state.rerollsThisBoss + 1 },
    profile: { ...doc.profile, tokens: { ...doc.profile.tokens, rerollTokens: doc.profile.tokens.rerollTokens - 1 } },
  };
  const pick = drawWeighted(bossCandidates(withRejected, rejected), (t) => bossWeight(withRejected, t, today), random);
  if (!pick) return null;
  const events: BossEvent[] = [];
  const next = activate(withRejected, pick, now, false, events);
  return { doc: next, events: [{ type: 'bossRerolled', taskId: pick.id }] };
}
