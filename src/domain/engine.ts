// ============================================================
// The rules engine. Every change to a Habitual document goes through a
// function here: each takes the current document and the time, and
// returns a new document plus the events worth telling the person about.
// Nothing here touches storage or the screen, so all of it is tested
// directly (tests/unit).
//
// Build guide sections: §3 progression, §5 tokens and boosts, §6 the
// day-boundary reconciler, streaks, vacation and rust, §8 scheduling,
// completion and same-day undo.
// ============================================================

import { addDays, dateRange, isoWeek, todayOf, type IsoWeek, type LocalDate } from './dates';
import { MAX_DAILY_GOAL, MIN_DAILY_GOAL, newId } from './doc';
import {
  boostAllowance,
  computeXP,
  masteryTier,
  PAR_HINT_RUNS,
  paragonTier,
  profileLevel,
  RANKS,
  skillLevel,
  type Rank,
  type XPResult,
} from './progression';
import { dueDateAfterCompletion, initialDueDate, nextOccurrenceAfter } from './schedule';
import { cleanReminders } from './engine-input';
import type {
  CompletionRecord,
  DailySummary,
  DayOutcome,
  EffortTier,
  HabitualDoc,
  RustStatus,
  ScheduleMode,
  ScheduleRule,
  Skill,
  SubTask,
  Task,
  TimeXPConfig,
  Tokens,
  UserProfile,
} from './types';
import { CATALOG } from './catalog';
import { rankTitleId, titleInfo } from './titles';
import { ACHIEVEMENTS, achievementTitleId, progressOf, type Achievement } from './achievements';
import { facts } from './facts';
import { bossCandidates, defeatBoss, isBossTask, rerollBoss, settleBoss, type BossEvent, type Random } from './boss';
import { elapsedSeconds, pauseTimer, resumeTimer, startTimer } from './timer';

// ---------- events ----------

export type TokenKind = keyof Tokens;

export type EngineEvent =
  | { type: 'levelUp'; level: number }
  | { type: 'rankUp'; rank: Rank }
  | { type: 'paragon'; tier: number }
  | { type: 'skillLevelUp'; skillId: string; level: number }
  | { type: 'masteryTier'; skillId: string; tier: string }
  | { type: 'tokenEarned'; token: TokenKind; count: number; overflowXP: number }
  | { type: 'goalMet'; xp: number; goal: number }
  | { type: 'rustCleared'; skillId: string }
  | { type: 'skillRusty'; skillId: string }
  | { type: 'streakFrozen'; date: LocalDate; streak: number }
  | { type: 'streakBroken'; date: LocalDate; streak: number }
  | { type: 'goalApplied'; goal: number }
  | { type: 'weekReset'; boosts: number }
  | { type: 'boostStripped'; taskId: string; refunded: boolean }
  | { type: 'vacationEnded' }
  | { type: 'bossDefeated'; taskId: string; hours: number }
  | { type: 'tooFastForSpeedBonus'; taskId: string }
  | { type: 'parHint'; taskId: string }
  | { type: 'achievement'; achievement: Achievement }
  | BossEvent;

export interface Result<T = undefined> {
  doc: HabitualDoc;
  events: EngineEvent[];
  value: T;
}

export class RuleError extends Error {
  constructor(
    readonly code:
      | 'not-found'
      | 'archived'
      | 'no-boosts'
      | 'rusty'
      | 'already-boosted'
      | 'not-boosted'
      | 'not-today'
      | 'already-undone'
      | 'vacation-active'
      | 'vacation-days'
      | 'vacation-start'
      | 'no-vacation'
      | 'title-locked'
      | 'boss-active'
      | 'timer-busy'
      | 'no-timer'
      | 'no-reroll'
      | 'clock-behind'
      | 'not-due'
      | 'no-due-date',
  ) {
    super(code);
  }
}

// ---------- caps and rewards (§5) ----------

export const TOKEN_CAPS: Record<TokenKind, number> = { streakFreezes: 3, vacationDays: 15, rerollTokens: 3 };
export const OVERFLOW_XP: Record<TokenKind, number> = { streakFreezes: 100, vacationDays: 150, rerollTokens: 200 };
const EARNED_STAT: Record<TokenKind, keyof UserProfile['stats']> = {
  streakFreezes: 'streakFreezesEarned',
  vacationDays: 'vacationDaysEarned',
  rerollTokens: 'rerollTokensEarned',
};

/** Days left in a skill's freshness window at which it shows At Risk. */
export const AT_RISK_DAYS = 2;

// ---------- small helpers ----------

const iso = (now: Date) => now.toISOString();
const isLive = (r: CompletionRecord) => !r.isUndone;

export function onVacation(profile: UserProfile, date: LocalDate): boolean {
  const v = profile.vacation;
  return v.isActive && !!v.startDate && !!v.endDate && v.startDate <= date && date <= v.endDate;
}

export function completionsOn(doc: HabitualDoc, date: LocalDate): CompletionRecord[] {
  return doc.completions.filter((r) => r.localDate === date && isLive(r));
}

export function xpOn(doc: HabitualDoc, date: LocalDate): number {
  return completionsOn(doc, date).reduce((sum, r) => sum + r.totalXPAwarded, 0);
}

/** The streak as it stands right now: the finished days, plus today once its goal is met. */
export function liveStreak(doc: HabitualDoc, now: Date): number {
  const today = todayOf(doc, now);
  const met = xpOn(doc, today) >= doc.profile.activeDailyXPGoal;
  return doc.profile.currentStreak + (met ? 1 : 0);
}

function rustFor(skill: Pick<Skill, 'freshnessWindowDays'>, days: number): RustStatus {
  const remaining = skill.freshnessWindowDays - days;
  if (remaining <= 0) return 'RUSTY';
  if (remaining <= AT_RISK_DAYS) return 'AT_RISK';
  return 'ACTIVE';
}

/** Days left before a skill turns Rusty (0 when it already has). */
export function freshnessLeft(skill: Skill): number {
  return Math.max(0, skill.freshnessWindowDays - skill.pausedRustDaysAccrued);
}

/** Grants tokens up to their cap; anything over the cap becomes Profile XP (§5.2). */
function grant(profile: UserProfile, token: TokenKind, count: number, events: EngineEvent[]): UserProfile {
  if (count <= 0) return profile;
  const have = profile.tokens[token];
  const fits = Math.max(0, Math.min(count, TOKEN_CAPS[token] - have));
  const over = count - fits;
  const overflowXP = over * OVERFLOW_XP[token];
  events.push({ type: 'tokenEarned', token, count, overflowXP });
  return {
    ...profile,
    tokens: { ...profile.tokens, [token]: have + fits },
    totalProfileXP: profile.totalProfileXP + overflowXP,
    bonusXP: profile.bonusXP + overflowXP,
    stats: {
      ...profile.stats,
      [EARNED_STAT[token]]: profile.stats[EARNED_STAT[token]] + count,
      overflowXP: profile.stats.overflowXP + overflowXP,
      overflowCount: profile.stats.overflowCount + over,
    },
  };
}

/**
 * Unlocks every Milestone Rank and Paragon tier the profile's XP has
 * reached, once each: a rank's title and tokens are latched, so an undo
 * that drops a level never takes them back and re-earning never doubles
 * them. Overflow XP from a reward can itself reach the next rank.
 */
function settleRanks(profile: UserProfile, events: EngineEvent[]): UserProfile {
  let p = profile;
  for (let guard = 0; guard < 100; guard++) {
    const level = profileLevel(p.totalProfileXP);
    const next = RANKS[p.highestRankReached]; // index is the next rank's position
    if (next && level >= next.level) {
      const before = RANKS[p.highestRankReached - 1]!;
      const titleId = rankTitleId(next);
      p = {
        ...p,
        highestRankReached: next.index,
        unlockedTitleIds: p.unlockedTitleIds.includes(titleId) ? p.unlockedTitleIds : [...p.unlockedTitleIds, titleId],
        // A larger boost allowance applies from this week on.
        weeklyBoosts: { ...p.weeklyBoosts, remaining: p.weeklyBoosts.remaining + Math.max(0, next.boosts - before.boosts) },
      };
      events.push({ type: 'rankUp', rank: next });
      p = grant(p, 'rerollTokens', next.rerollTokens, events);
      continue;
    }
    const tier = paragonTier(level);
    if (tier > p.paragonTiersRewarded) {
      p = { ...p, paragonTiersRewarded: p.paragonTiersRewarded + 1 };
      events.push({ type: 'paragon', tier: p.paragonTiersRewarded });
      p = grant(p, 'rerollTokens', 1, events);
      continue;
    }
    return p;
  }
  return p;
}

function withLevelEvents(before: UserProfile, after: UserProfile, events: EngineEvent[]): void {
  const from = profileLevel(before.totalProfileXP);
  const to = profileLevel(after.totalProfileXP);
  if (to > from) events.unshift({ type: 'levelUp', level: to });
}

function touch(profile: UserProfile, now: Date): UserProfile {
  const stamp = iso(now);
  return !profile.lastActiveTimestamp || stamp > profile.lastActiveTimestamp ? { ...profile, lastActiveTimestamp: stamp } : profile;
}

/** Takes the boosts off tasks in the given skills, refunding those applied this week. */
function stripBoosts(doc: HabitualDoc, skillIds: Set<string>, week: IsoWeek, events: EngineEvent[]): HabitualDoc {
  let refunds = 0;
  const tasks = doc.tasks.map((t) => {
    if (!t.isBoostedThisWeek || !skillIds.has(t.skillId)) return t;
    const refunded = t.boostWeek === week;
    if (refunded) refunds++;
    events.push({ type: 'boostStripped', taskId: t.id, refunded });
    return { ...t, isBoostedThisWeek: false, boostWeek: null };
  });
  if (tasks.every((t, i) => t === doc.tasks[i])) return doc;
  const p = doc.profile;
  return { ...doc, tasks, profile: { ...p, weeklyBoosts: { ...p.weeklyBoosts, remaining: p.weeklyBoosts.remaining + refunds } } };
}

// ---------- the clock (§12.2) ----------

/** How far the clock may seem to go back (time zones, a small correction) before Habitual waits for it. */
export const CLOCK_SLACK_MS = 24 * 3_600_000;

/**
 * The phone's clock is more than a day behind the latest moment Habitual
 * has seen. Until it catches up, no day is settled and nothing can be
 * completed, so a clock set back can't log chores into days gone by.
 */
export function clockBehind(doc: HabitualDoc, now: Date): boolean {
  const last = doc.profile.lastActiveTimestamp;
  return !!last && now.getTime() < Date.parse(last) - CLOCK_SLACK_MS;
}

/**
 * The date a completion now belongs to: today on the phone's clock, but
 * never a day already settled. Flying west across midnight can make the
 * local date go back; completions then join the first open day, so
 * nothing is ever logged into a finished day.
 */
export function ledgerToday(doc: HabitualDoc, now: Date): LocalDate {
  const local = todayOf(doc, now);
  const settled = doc.profile.lastEvaluatedDate;
  return settled && local <= settled ? addDays(settled, 1) : local;
}

// ---------- the day-boundary reconciler (§6.1) ----------

const noLuck: Random = () => 0.999999;

/**
 * Settles every finished day since the last one settled, strictly in
 * order, then runs the checks for today. Safe to call at any time: with
 * nothing to settle it changes nothing (and returns the same document).
 */
/**
 * `random` draws the weekly Boss roll. The app passes Math.random; the
 * default never wins a roll that isn't certain, so tests stay put.
 */
export function reconcile(doc: HabitualDoc, now: Date, random: Random = noLuck): Result {
  // A clock set back pauses everything until it catches up (§12.2).
  if (clockBehind(doc, now)) return { doc, events: [], value: undefined };
  const today = todayOf(doc, now);
  const events: EngineEvent[] = [];
  let p = doc.profile;
  let skills = doc.skills;
  const summaries: DailySummary[] = [];

  if (p.lastEvaluatedDate === null) {
    // A new document: nothing before today is the person's to answer for.
    p = { ...p, lastEvaluatedDate: addDays(today, -1) };
  }

  const first = addDays(p.lastEvaluatedDate!, 1);
  const last = addDays(today, -1);
  if (first <= last) {
    // One pass over the ledger, grouped by day, rather than one per day.
    const byDate = new Map<LocalDate, CompletionRecord[]>();
    for (const r of doc.completions) {
      if (r.isUndone || r.localDate < first || r.localDate > last) continue;
      const list = byDate.get(r.localDate);
      if (list) list.push(r);
      else byDate.set(r.localDate, [r]);
    }

    for (const day of dateRange(first, last)) {
      // 1. A goal changed on an earlier day takes effect from the day after.
      if (p.pendingDailyXPGoal !== null && (!p.pendingDailyXPGoalFrom || day >= p.pendingDailyXPGoalFrom)) {
        p = { ...p, activeDailyXPGoal: p.pendingDailyXPGoal, pendingDailyXPGoal: null, pendingDailyXPGoalFrom: null };
      }
      const records = byDate.get(day) ?? [];
      const xp = records.reduce((sum, r) => sum + r.totalXPAwarded, 0);
      const goal = p.activeDailyXPGoal;

      // 2. The streak.
      let outcome: DayOutcome;
      if (onVacation(p, day)) {
        outcome = 'VACATION';
      } else if (xp >= goal) {
        outcome = 'GOAL_MET';
        const streak = p.currentStreak + 1;
        p = { ...p, currentStreak: streak, totalGoalMetDays: p.totalGoalMetDays + 1, longestStreak: Math.max(p.longestStreak, streak) };
        if (streak === 3 && !p.firstStreakFreezeGranted) {
          p = grant({ ...p, firstStreakFreezeGranted: true }, 'streakFreezes', 1, events);
        }
        if (streak % 7 === 0) p = grant(p, 'streakFreezes', 1, events);
        if (streak % 14 === 0) p = grant(p, 'vacationDays', 1, events);
        if (streak % 30 === 0) p = grant(p, 'vacationDays', 2, events);
      } else if (p.currentStreak > 0 && p.tokens.streakFreezes > 0) {
        // A freeze only spends itself protecting a streak there is to protect.
        outcome = 'STREAK_FROZEN';
        p = {
          ...p,
          tokens: { ...p.tokens, streakFreezes: p.tokens.streakFreezes - 1 },
          stats: { ...p.stats, streakFreezesUsed: p.stats.streakFreezesUsed + 1 },
        };
        events.push({ type: 'streakFrozen', date: day, streak: p.currentStreak });
      } else {
        outcome = 'MISSED';
        if (p.currentStreak > 0) events.push({ type: 'streakBroken', date: day, streak: p.currentStreak });
        p = { ...p, currentStreak: 0 };
      }

      // 3. Rust, paused on vacation days.
      const active = skills.filter((s) => !s.isArchived);
      if (outcome !== 'VACATION') {
        const touched = new Set(records.map((r) => r.skillId));
        const newlyRusty = new Set<string>();
        skills = skills.map((s) => {
          if (s.isArchived) return s;
          const days = touched.has(s.id) ? 0 : s.pausedRustDaysAccrued + 1;
          const status = rustFor(s, days);
          if (status === 'RUSTY' && s.rustStatus !== 'RUSTY') newlyRusty.add(s.id);
          return days === s.pausedRustDaysAccrued && status === s.rustStatus ? s : { ...s, pausedRustDaysAccrued: days, rustStatus: status };
        });
        for (const id of newlyRusty) events.push({ type: 'skillRusty', skillId: id });
        if (newlyRusty.size) {
          const stripped = stripBoosts({ ...doc, tasks: doc.tasks, profile: p }, newlyRusty, isoWeek(today), events);
          doc = { ...doc, tasks: stripped.tasks };
          p = stripped.profile;
        }
        const rusty = skills.filter((s) => !s.isArchived && s.rustStatus === 'RUSTY').length;
        if (active.length > 0 && rusty === 0) {
          const run = p.currentZeroRustStreak + 1;
          p = { ...p, currentZeroRustStreak: run, longestZeroRustStreak: Math.max(p.longestZeroRustStreak, run) };
        } else {
          p = { ...p, currentZeroRustStreak: 0 };
        }
      }

      // 4. The day's summary.
      summaries.push({
        date: day,
        xpEarned: xp,
        dailyGoalTarget: goal,
        tasksCompleted: records.length,
        minutesLogged: Math.round(records.reduce((sum, r) => sum + r.durationSecondsLogged, 0) / 60),
        dayOutcome: outcome,
        rustySkillCountAtEndOfDay: skills.filter((s) => !s.isArchived && s.rustStatus === 'RUSTY').length,
        distinctSkillsUsedCount: new Set(records.map((r) => r.skillId)).size,
      });

      // 5. Advance.
      p = { ...p, lastEvaluatedDate: day };
      if (p.vacation.isActive && p.vacation.endDate && day >= p.vacation.endDate) {
        p = { ...p, vacation: { isActive: false, startDate: null, endDate: null }, stats: { ...p.stats, vacationsKept: p.stats.vacationsKept + (p.currentStreak > 0 ? 1 : 0) } };
        events.push({ type: 'vacationEnded' });
      }
    }
  }

  // Current-day checks.
  if (p.pendingDailyXPGoal !== null && p.pendingDailyXPGoalFrom && today >= p.pendingDailyXPGoalFrom) {
    events.push({ type: 'goalApplied', goal: p.pendingDailyXPGoal });
    p = { ...p, activeDailyXPGoal: p.pendingDailyXPGoal, pendingDailyXPGoal: null, pendingDailyXPGoalFrom: null };
  }
  if (p.vacation.isActive && p.vacation.endDate && p.vacation.endDate < today) {
    p = { ...p, vacation: { isActive: false, startDate: null, endDate: null } };
    events.push({ type: 'vacationEnded' });
  }
  let tasks = doc.tasks;
  const week = isoWeek(today);
  if (p.weeklyBoosts.lastResetWeek !== week) {
    // Monday: last week's unused boosts lapse, and the allowance refills.
    const allowance = boostAllowance(profileLevel(p.totalProfileXP));
    if (p.weeklyBoosts.lastResetWeek !== null) events.push({ type: 'weekReset', boosts: allowance });
    tasks = tasks.map((t) => (t.isBoostedThisWeek ? { ...t, isBoostedThisWeek: false, boostWeek: null } : t));
    p = { ...p, weeklyBoosts: { remaining: allowance, lastResetWeek: week } };
  }
  const before = p;
  p = settleRanks(p, events);
  withLevelEvents(before, p, events);

  const changed = p !== doc.profile || skills !== doc.skills || tasks !== doc.tasks || summaries.length > 0;
  let next: HabitualDoc = changed
    ? { ...doc, profile: p, skills, tasks, dailySummaries: summaries.length ? [...doc.dailySummaries, ...summaries] : doc.dailySummaries }
    : doc;

  // The Boss Project: expiry, a waiting spawn, and the weekly roll (§7).
  const boss = settleBoss(next, now, random, onVacation(next.profile, today));
  next = boss.doc;
  events.push(...boss.events);
  return { doc: next, events, value: undefined };
}

// ---------- completing a task (§3.1, §8) ----------

export interface CompleteOptions {
  /** Seconds to credit: from the timer, or the person's estimate for an untimed duration task. */
  durationSeconds?: number;
  timerUsed?: boolean;
  quickPicked?: boolean;
}

export interface Completion {
  record: CompletionRecord;
  xp: XPResult;
}

export function completeTask(doc: HabitualDoc, taskId: string, options: CompleteOptions, now: Date): Result<Completion> {
  if (clockBehind(doc, now)) throw new RuleError('clock-behind');
  const today = ledgerToday(doc, now);
  const task = doc.tasks.find((t) => t.id === taskId);
  if (!task) throw new RuleError('not-found');
  const skill = doc.skills.find((s) => s.id === task.skillId);
  if (!skill) throw new RuleError('not-found');
  if (task.isArchived || skill.isArchived) throw new RuleError('archived');

  const cfg = task.timeXPConfig;
  const timeMode = cfg.enabled ? cfg.mode : null;
  const timerUsed = !!options.timerUsed;
  const fallbackSeconds = timeMode && timeMode !== 'SPEED_BONUS' && cfg.estimatedMinutes ? cfg.estimatedMinutes * 60 : 0;
  const seconds = Math.max(0, Math.round(options.durationSeconds ?? fallbackSeconds));
  const bossState = doc.bossProjectState;
  const isBoss = isBossTask(doc, task.id) && !!bossState.expiresAtTimestamp && now.getTime() < Date.parse(bossState.expiresAtTimestamp);
  const boosted = task.isBoostedThisWeek && !isBoss && skill.rustStatus !== 'RUSTY';
  const xp = computeXP({
    effortTier: task.effortTier,
    timeMode,
    durationSeconds: seconds,
    timerUsed,
    targetMinutes: cfg.targetMinutes,
    boosted,
    boss: isBoss,
  });

  const clearedRust = skill.rustStatus === 'RUSTY';
  const record: CompletionRecord = {
    id: newId(),
    taskId: task.id,
    skillId: skill.id,
    taskTitleSnapshot: task.title,
    completedAtTimestamp: iso(now),
    localDate: today,
    effortTierSnapshot: task.effortTier,
    scheduleModeSnapshot: task.scheduleMode,
    timeXPModeSnapshot: timeMode ?? 'NONE',
    durationSecondsLogged: timeMode || timerUsed ? seconds : 0,
    timerUsed,
    targetMinutesSnapshot: timeMode === 'SPEED_BONUS' ? cfg.targetMinutes : null,
    beatTargetTime: xp.beatTargetTime,
    hitMaxSpeedCap: xp.hitMaxSpeedCap,
    subTaskCountSnapshot: task.subTasks.filter((s) => s.isCompleted).length,
    subTaskTotalSnapshot: task.subTasks.length,
    wasQuickPicked: !!options.quickPicked,
    baseXP: xp.baseXP,
    timeXP: xp.timeXP,
    multiplierApplied: xp.multiplier,
    totalXPAwarded: xp.total,
    wasBoosted: boosted,
    wasBossProject: isBoss,
    clearedSkillRust: clearedRust,
    previousDueDateSnapshot: task.nextDueDate,
    previousSkillLastActivityDate: skill.lastActivityDate,
    previousSkillRustStatus: skill.rustStatus,
    previousSkillRustDays: skill.pausedRustDaysAccrued,
    previousTaskLastCompletedDate: task.lastCompletedDate,
    previousTaskArchived: task.isArchived,
    previousSubTasks: task.subTasks,
    previousConsecutiveMaxSpeedRuns: cfg.consecutiveMaxSpeedRuns,
    previousBossState: isBoss ? bossState : null,
    previousBossWinStreak: doc.profile.currentBossWinStreak,
    previousLongestBossWinStreak: doc.profile.longestBossWinStreak,
    isUndone: false,
  };

  const events: EngineEvent[] = [];
  if (xp.tooFastForSpeedBonus) events.push({ type: 'tooFastForSpeedBonus', taskId: task.id });
  const oneOff = task.scheduleMode === 'ONE_OFF';
  const speedRuns = timeMode === 'SPEED_BONUS' && timerUsed ? (xp.hitMaxSpeedCap ? cfg.consecutiveMaxSpeedRuns + 1 : 0) : cfg.consecutiveMaxSpeedRuns;
  // A tightened par beaten on the timer counts for Raising the Bar.
  const tightenedWin = !!task.parTightened && xp.beatTargetTime;
  const nextTask: Task = {
    ...task,
    ...(tightenedWin ? { parTightened: false } : {}),
    nextDueDate: oneOff ? task.nextDueDate : dueDateAfterCompletion(task, today),
    isArchived: oneOff,
    lastCompletedDate: today,
    // A recurring checklist starts fresh for the next round.
    subTasks: oneOff ? task.subTasks : task.subTasks.map((s) => (s.isCompleted ? { ...s, isCompleted: false } : s)),
    isBoostedThisWeek: boosted ? false : task.isBoostedThisWeek,
    boostWeek: boosted ? null : task.boostWeek,
    timeXPConfig: { ...cfg, consecutiveMaxSpeedRuns: speedRuns },
  };

  const skillLevelBefore = skillLevel(skill.totalSkillXP);
  const nextSkill: Skill = {
    ...skill,
    totalSkillXP: skill.totalSkillXP + xp.total,
    lastActivityDate: today,
    pausedRustDaysAccrued: 0,
    rustStatus: 'ACTIVE',
  };
  const skillLevelAfter = skillLevel(nextSkill.totalSkillXP);
  if (clearedRust) events.push({ type: 'rustCleared', skillId: skill.id });
  if (skillLevelAfter > skillLevelBefore) {
    events.push({ type: 'skillLevelUp', skillId: skill.id, level: skillLevelAfter });
    const tier = masteryTier(skillLevelAfter);
    if (tier.index > masteryTier(skillLevelBefore).index) events.push({ type: 'masteryTier', skillId: skill.id, tier: tier.name });
  }

  const goal = doc.profile.activeDailyXPGoal;
  const xpBefore = xpOn(doc, today);
  if (xpBefore < goal && xpBefore + xp.total >= goal) events.push({ type: 'goalMet', xp: xpBefore + xp.total, goal });

  const before = doc.profile;
  let p: UserProfile = {
    ...before,
    totalProfileXP: before.totalProfileXP + xp.total,
    firstActivityDate: before.firstActivityDate ?? today,
    stats: {
      ...before.stats,
      rustRecoveries: before.stats.rustRecoveries + (clearedRust ? 1 : 0),
      parTightenWins: before.stats.parTightenWins + (tightenedWin ? 1 : 0),
    },
  };
  p = touch(settleRanks(p, events), now);
  withLevelEvents(before, p, events);
  if (speedRuns >= PAR_HINT_RUNS && cfg.consecutiveMaxSpeedRuns < PAR_HINT_RUNS) events.push({ type: 'parHint', taskId: task.id });

  let next: HabitualDoc = {
    ...doc,
    profile: p,
    tasks: doc.tasks.map((t) => (t.id === task.id ? nextTask : t)),
    skills: doc.skills.map((s) => (s.id === skill.id ? nextSkill : s)),
    completions: [...doc.completions, record],
    // Finishing a task ends its timer.
    activeTimer: doc.activeTimer?.taskId === task.id ? null : doc.activeTimer,
  };
  if (isBoss) {
    next = defeatBoss(next, record.id, now);
    const spawned = Date.parse(bossState.firstSpawnedAtTimestamp ?? bossState.spawnedAtTimestamp ?? iso(now));
    events.unshift({ type: 'bossDefeated', taskId: task.id, hours: (now.getTime() - spawned) / 3_600_000 });
  }
  return { doc: next, events, value: { record, xp } };
}

// ---------- same-day undo (§8.3) ----------

/**
 * After undoing a completion, a task or skill should look as it did after
 * the latest completion that still stands. That state is the snapshot
 * taken by the first of today's records after it, so that is the one
 * restored. When a later completion still stands, nothing is restored.
 */
function snapshotToRestore(records: CompletionRecord[], undoneId: string, today: LocalDate): CompletionRecord | null {
  const standing = records.filter((r) => isLive(r) && r.id !== undoneId);
  const lastStanding = standing.reduce<string>((max, r) => (r.completedAtTimestamp > max ? r.completedAtTimestamp : max), '');
  const after = records
    .filter((r) => r.localDate === today && r.completedAtTimestamp > lastStanding)
    .sort((a, b) => a.completedAtTimestamp.localeCompare(b.completedAtTimestamp));
  return after[0] ?? null;
}

export function canUndo(doc: HabitualDoc, record: CompletionRecord, now: Date): boolean {
  return isLive(record) && record.localDate === ledgerToday(doc, now);
}

export function undoCompletion(doc: HabitualDoc, recordId: string, now: Date): Result<CompletionRecord> {
  const today = ledgerToday(doc, now);
  const record = doc.completions.find((r) => r.id === recordId);
  if (!record) throw new RuleError('not-found');
  if (record.isUndone) throw new RuleError('already-undone');
  if (record.localDate !== today) throw new RuleError('not-today');

  const events: EngineEvent[] = [];
  const week = isoWeek(today);
  let completions = doc.completions.map((r) => (r.id === recordId ? { ...r, isUndone: true } : r));
  let p: UserProfile = { ...doc.profile, totalProfileXP: Math.max(0, doc.profile.totalProfileXP - record.totalXPAwarded) };

  // The task.
  const taskRecords = doc.completions.filter((r) => r.taskId === record.taskId);
  const taskSnap = snapshotToRestore(taskRecords, recordId, today);
  let refundBoost = false;
  const tasks = doc.tasks.map((t) => {
    if (t.id !== record.taskId) return t;
    let next = t;
    if (taskSnap) {
      next = {
        ...t,
        nextDueDate: taskSnap.previousDueDateSnapshot,
        lastCompletedDate: taskSnap.previousTaskLastCompletedDate,
        isArchived: taskSnap.previousTaskArchived,
        subTasks: taskSnap.previousSubTasks,
        timeXPConfig: { ...t.timeXPConfig, consecutiveMaxSpeedRuns: taskSnap.previousConsecutiveMaxSpeedRuns },
      };
    }
    if (record.wasBoosted) {
      if (next.isBoostedThisWeek) refundBoost = true;
      else next = { ...next, isBoostedThisWeek: true, boostWeek: week };
    }
    return next;
  });

  // The skill.
  const skillRecords = doc.completions.filter((r) => r.skillId === record.skillId);
  const skillSnap = snapshotToRestore(skillRecords, recordId, today);
  let rustReturned = false;
  const skills = doc.skills.map((s) => {
    if (s.id !== record.skillId) return s;
    const next: Skill = { ...s, totalSkillXP: Math.max(0, s.totalSkillXP - record.totalXPAwarded) };
    if (skillSnap) {
      next.lastActivityDate = skillSnap.previousSkillLastActivityDate ?? s.lastActivityDate;
      next.rustStatus = skillSnap.previousSkillRustStatus;
      next.pausedRustDaysAccrued = skillSnap.previousSkillRustDays;
      rustReturned = next.rustStatus === 'RUSTY';
    }
    return next;
  });

  // A rust recovery stays counted while another of today's completions still did it.
  if (record.clearedSkillRust) {
    const heir = completions
      .filter((r) => isLive(r) && r.skillId === record.skillId && r.localDate === today && r.completedAtTimestamp > record.completedAtTimestamp)
      .sort((a, b) => a.completedAtTimestamp.localeCompare(b.completedAtTimestamp))[0];
    if (heir) completions = completions.map((r) => (r.id === heir.id ? { ...r, clearedSkillRust: true } : r));
    else p = { ...p, stats: { ...p.stats, rustRecoveries: Math.max(0, p.stats.rustRecoveries - 1) } };
  }

  if (refundBoost) p = { ...p, weeklyBoosts: { ...p.weeklyBoosts, remaining: p.weeklyBoosts.remaining + 1 } };
  if (!completions.some(isLive)) p = { ...p, firstActivityDate: null };

  // An unexpired Boss beaten by this completion comes back, with its hunt streak as it was.
  let bossProjectState = doc.bossProjectState;
  let bossProjectHistory = doc.bossProjectHistory;
  const prevBoss = record.previousBossState;
  if (record.wasBossProject && prevBoss?.expiresAtTimestamp && now.getTime() < Date.parse(prevBoss.expiresAtTimestamp) && bossProjectState.status === 'COOLDOWN') {
    bossProjectState = prevBoss;
    bossProjectHistory = bossProjectHistory.map((h) => (h.recordId === record.id ? { ...h, isUndone: true } : h));
    p = { ...p, currentBossWinStreak: record.previousBossWinStreak, longestBossWinStreak: record.previousLongestBossWinStreak };
  }

  let next: HabitualDoc = { ...doc, completions, tasks, skills, bossProjectState, bossProjectHistory, profile: touch(p, now) };
  if (rustReturned) next = stripBoosts(next, new Set([record.skillId]), week, events);
  return { doc: next, events, value: { ...record, isUndone: true } };
}

// ---------- weekly boosts (§5.3) ----------

export type BoostBlock = 'no-boosts' | 'rusty' | 'archived' | 'boss' | null;

export function boostBlock(doc: HabitualDoc, task: Task): BoostBlock {
  const skill = doc.skills.find((s) => s.id === task.skillId);
  if (task.isArchived || !skill || skill.isArchived) return 'archived';
  if (skill.rustStatus === 'RUSTY') return 'rusty';
  if (doc.bossProjectState.status === 'ACTIVE' && doc.bossProjectState.activeTaskId === task.id) return 'boss';
  if (!task.isBoostedThisWeek && doc.profile.weeklyBoosts.remaining <= 0) return 'no-boosts';
  return null;
}

export function applyBoost(doc: HabitualDoc, taskId: string, now: Date): Result {
  const task = doc.tasks.find((t) => t.id === taskId);
  if (!task) throw new RuleError('not-found');
  if (task.isBoostedThisWeek) throw new RuleError('already-boosted');
  const block = boostBlock(doc, task);
  if (block === 'boss') throw new RuleError('archived');
  if (block) throw new RuleError(block);
  const week = isoWeek(todayOf(doc, now));
  const p = doc.profile;
  return {
    doc: {
      ...doc,
      tasks: doc.tasks.map((t) => (t.id === taskId ? { ...t, isBoostedThisWeek: true, boostWeek: week } : t)),
      profile: touch({ ...p, weeklyBoosts: { ...p.weeklyBoosts, remaining: p.weeklyBoosts.remaining - 1 } }, now),
    },
    events: [],
    value: undefined,
  };
}

export function removeBoost(doc: HabitualDoc, taskId: string, now: Date): Result {
  const task = doc.tasks.find((t) => t.id === taskId);
  if (!task) throw new RuleError('not-found');
  if (!task.isBoostedThisWeek) throw new RuleError('not-boosted');
  const refund = task.boostWeek === isoWeek(todayOf(doc, now)) ? 1 : 0;
  const p = doc.profile;
  return {
    doc: {
      ...doc,
      tasks: doc.tasks.map((t) => (t.id === taskId ? { ...t, isBoostedThisWeek: false, boostWeek: null } : t)),
      profile: touch({ ...p, weeklyBoosts: { ...p.weeklyBoosts, remaining: p.weeklyBoosts.remaining + refund } }, now),
    },
    events: [],
    value: undefined,
  };
}

// ---------- the Daily XP Goal (§6.2) ----------

export function setDailyGoal(doc: HabitualDoc, goal: number, now: Date): Result<'now' | 'tomorrow'> {
  const value = Math.min(MAX_DAILY_GOAL, Math.max(MIN_DAILY_GOAL, Math.round(goal)));
  const p = doc.profile;
  // Before the first completion (onboarding), the goal applies at once.
  if (p.firstActivityDate === null) {
    return {
      doc: { ...doc, profile: touch({ ...p, activeDailyXPGoal: value, pendingDailyXPGoal: null, pendingDailyXPGoalFrom: null }, now) },
      events: [],
      value: 'now',
    };
  }
  const pending = value === p.activeDailyXPGoal ? null : value;
  return {
    doc: {
      ...doc,
      profile: touch({ ...p, pendingDailyXPGoal: pending, pendingDailyXPGoalFrom: pending === null ? null : addDays(todayOf(doc, now), 1) }, now),
    },
    events: [],
    value: 'tomorrow',
  };
}

// ---------- Vacation Mode (§6.3) ----------

export function startVacation(doc: HabitualDoc, startDate: LocalDate, days: number, now: Date): Result {
  const today = todayOf(doc, now);
  const p = doc.profile;
  if (p.vacation.isActive) throw new RuleError('vacation-active');
  if (startDate < today) throw new RuleError('vacation-start');
  const n = Math.round(days);
  if (n < 1 || n > p.tokens.vacationDays) throw new RuleError('vacation-days');
  return {
    doc: {
      ...doc,
      profile: touch(
        {
          ...p,
          tokens: { ...p.tokens, vacationDays: p.tokens.vacationDays - n },
          vacation: { isActive: true, startDate, endDate: addDays(startDate, n - 1) },
          stats: { ...p.stats, vacationDaysTaken: p.stats.vacationDaysTaken + n },
        },
        now,
      ),
    },
    events: [],
    value: undefined,
  };
}

/** Ends Vacation Mode early, refunding the whole days still ahead. Today, if it is a vacation day, stays one. */
export function endVacation(doc: HabitualDoc, now: Date): Result<number> {
  const today = todayOf(doc, now);
  const p = doc.profile;
  const v = p.vacation;
  if (!v.isActive || !v.startDate || !v.endDate) throw new RuleError('no-vacation');
  const firstUnused = v.startDate > today ? v.startDate : addDays(today, 1);
  const unused = firstUnused <= v.endDate ? dateRange(firstUnused, v.endDate).length : 0;
  const refund = Math.min(unused, TOKEN_CAPS.vacationDays - p.tokens.vacationDays);
  const started = v.startDate <= today;
  return {
    doc: {
      ...doc,
      profile: touch(
        {
          ...p,
          tokens: { ...p.tokens, vacationDays: p.tokens.vacationDays + refund },
          vacation: started ? { isActive: true, startDate: v.startDate, endDate: today } : { isActive: false, startDate: null, endDate: null },
          stats: { ...p.stats, vacationDaysTaken: Math.max(0, p.stats.vacationDaysTaken - unused) },
        },
        now,
      ),
    },
    events: [],
    value: refund,
  };
}

// ---------- titles (§3.4) ----------

export function equipTitle(doc: HabitualDoc, titleId: string | null, now: Date): Result {
  if (titleId !== null && (!doc.profile.unlockedTitleIds.includes(titleId) || !titleInfo(titleId))) throw new RuleError('title-locked');
  return { doc: { ...doc, profile: touch({ ...doc.profile, equippedTitleId: titleId }, now) }, events: [], value: undefined };
}

// ---------- skills ----------

export interface SkillInput {
  name: string;
  icon: string;
  freshnessWindowDays: number;
}

const clampFreshness = (n: number) => Math.min(30, Math.max(3, Math.round(n)));

function makeSkill(input: SkillInput & { templateKey?: string | null }, today: LocalDate, now: Date): Skill {
  return {
    id: newId(),
    templateKey: input.templateKey ?? null,
    name: input.name.trim(),
    icon: input.icon,
    isTemplate: !!input.templateKey,
    isArchived: false,
    totalSkillXP: 0,
    freshnessWindowDays: clampFreshness(input.freshnessWindowDays),
    rustStatus: 'ACTIVE',
    lastActivityDate: today,
    pausedRustDaysAccrued: 0,
    createdAt: iso(now),
  };
}

export function createSkill(doc: HabitualDoc, input: SkillInput, now: Date): Result<Skill> {
  const skill = makeSkill(input, todayOf(doc, now), now);
  return { doc: { ...doc, skills: [...doc.skills, skill] }, events: [], value: skill };
}

export function updateSkill(doc: HabitualDoc, id: string, patch: Partial<SkillInput>, now: Date): Result {
  const skill = doc.skills.find((s) => s.id === id);
  if (!skill) throw new RuleError('not-found');
  const next: Skill = {
    ...skill,
    ...(patch.name !== undefined ? { name: patch.name.trim() || skill.name } : {}),
    ...(patch.icon !== undefined ? { icon: patch.icon } : {}),
  };
  if (patch.freshnessWindowDays !== undefined) {
    next.freshnessWindowDays = clampFreshness(patch.freshnessWindowDays);
    next.rustStatus = rustFor(next, next.pausedRustDaysAccrued);
  }
  const events: EngineEvent[] = [];
  let out: HabitualDoc = { ...doc, skills: doc.skills.map((s) => (s.id === id ? next : s)) };
  if (next.rustStatus === 'RUSTY' && skill.rustStatus !== 'RUSTY') out = stripBoosts(out, new Set([id]), isoWeek(todayOf(doc, now)), events);
  return { doc: out, events, value: undefined };
}

/** Archived skills keep their XP and history and are exempt from rust; coming back, they start fresh. */
export function setSkillArchived(doc: HabitualDoc, id: string, archived: boolean, now: Date): Result {
  const skill = doc.skills.find((s) => s.id === id);
  if (!skill) throw new RuleError('not-found');
  // A Boss Project is beaten or left to expire, never archived away.
  if (archived && doc.tasks.some((t) => t.skillId === id && isBossTask(doc, t.id))) throw new RuleError('boss-active');
  const events: EngineEvent[] = [];
  const next: Skill = archived
    ? { ...skill, isArchived: true }
    : { ...skill, isArchived: false, rustStatus: 'ACTIVE', pausedRustDaysAccrued: 0, lastActivityDate: todayOf(doc, now) };
  let out: HabitualDoc = { ...doc, skills: doc.skills.map((s) => (s.id === id ? next : s)) };
  if (archived) {
    out = stripBoosts(out, new Set([id]), isoWeek(todayOf(doc, now)), events);
    const timerTask = out.activeTimer && out.tasks.find((t) => t.id === out.activeTimer!.taskId);
    if (timerTask?.skillId === id) out = { ...out, activeTimer: null };
  }
  return { doc: out, events, value: undefined };
}

// ---------- tasks ----------

export interface TaskInput {
  skillId: string;
  title: string;
  notes: string;
  effortTier: EffortTier;
  timeXPConfig: Omit<TimeXPConfig, 'consecutiveMaxSpeedRuns'>;
  scheduleMode: ScheduleMode;
  scheduleRule: ScheduleRule | null;
  /** First due date for ROLLING and ONE_OFF (and the earliest for FIXED). */
  startDate: LocalDate | null;
  subTasks: SubTask[];
  /** HH:MM times for reminders on the due date, up to three; never for an any-time task. */
  reminderTimes?: string[];
}

const remindersFor = (input: TaskInput) => (input.scheduleMode === 'REPEATABLE_ANYTIME' ? [] : cleanReminders(input.reminderTimes ?? []));

function cleanTime(cfg: TaskInput['timeXPConfig']): TimeXPConfig {
  const minutes = (n: number | null, lo: number) => (n === null || !Number.isFinite(n) ? null : Math.max(lo, Math.round(n)));
  const targetMinutes = minutes(cfg.targetMinutes, 2);
  return {
    enabled: cfg.enabled && (cfg.mode !== 'SPEED_BONUS' || targetMinutes !== null),
    mode: cfg.mode,
    estimatedMinutes: minutes(cfg.estimatedMinutes, 1),
    targetMinutes,
    consecutiveMaxSpeedRuns: 0,
  };
}

function makeTask(input: TaskInput, catalogKey: string | null, today: LocalDate, now: Date): Task {
  return {
    id: newId(),
    skillId: input.skillId,
    catalogKey,
    title: input.title.trim(),
    notes: input.notes.trim(),
    effortTier: input.effortTier,
    timeXPConfig: cleanTime(input.timeXPConfig),
    scheduleMode: input.scheduleMode,
    scheduleRule: input.scheduleRule,
    nextDueDate: initialDueDate(input.scheduleMode, input.scheduleRule, today, input.startDate && input.startDate >= today ? input.startDate : null),
    reminderTimes: remindersFor(input),
    pinned: false,
    isBoostedThisWeek: false,
    boostWeek: null,
    subTasks: input.subTasks.filter((s) => s.title.trim()).map((s) => ({ ...s, title: s.title.trim() })),
    isArchived: false,
    lastCompletedDate: null,
    createdAt: iso(now),
  };
}

export function createTask(doc: HabitualDoc, input: TaskInput, now: Date): Result<Task> {
  if (!doc.skills.some((s) => s.id === input.skillId)) throw new RuleError('not-found');
  const task = makeTask(input, null, todayOf(doc, now), now);
  return { doc: { ...doc, tasks: [...doc.tasks, task] }, events: [], value: task };
}

/** Edits a task. A changed schedule takes effect from today; the due date can be set directly. */
export function updateTask(doc: HabitualDoc, id: string, input: TaskInput, now: Date): Result {
  const task = doc.tasks.find((t) => t.id === id);
  if (!task) throw new RuleError('not-found');
  const today = todayOf(doc, now);
  const scheduleChanged = task.scheduleMode !== input.scheduleMode || JSON.stringify(task.scheduleRule) !== JSON.stringify(input.scheduleRule);
  let nextDueDate = task.nextDueDate;
  if (input.scheduleMode === 'REPEATABLE_ANYTIME') nextDueDate = null;
  else if (input.scheduleMode === 'ONE_OFF' || input.scheduleMode === 'ROLLING') nextDueDate = input.startDate ?? (input.scheduleMode === 'ROLLING' ? today : null);
  else if (scheduleChanged) nextDueDate = initialDueDate('FIXED', input.scheduleRule, today);
  const time = cleanTime(input.timeXPConfig);
  const next: Task = {
    ...task,
    skillId: input.skillId,
    title: input.title.trim() || task.title,
    notes: input.notes.trim(),
    effortTier: input.effortTier,
    timeXPConfig: { ...time, consecutiveMaxSpeedRuns: task.timeXPConfig.consecutiveMaxSpeedRuns },
    scheduleMode: input.scheduleMode,
    scheduleRule: input.scheduleRule,
    nextDueDate,
    reminderTimes: remindersFor(input),
    subTasks: input.subTasks.filter((s) => s.title.trim()).map((s) => ({ ...s, title: s.title.trim() })),
  };
  const events: EngineEvent[] = [];
  let out: HabitualDoc = { ...doc, tasks: doc.tasks.map((t) => (t.id === id ? next : t)) };
  // Moved into a Rusty skill: a boost can't come with it.
  const skill = doc.skills.find((s) => s.id === next.skillId);
  if (next.isBoostedThisWeek && skill?.rustStatus === 'RUSTY') out = stripBoosts(out, new Set([skill.id]), isoWeek(today), events);
  return { doc: out, events, value: undefined };
}

/** Archiving is the soft delete: history stays, and a boost on it is refunded. */
export function setTaskArchived(doc: HabitualDoc, id: string, archived: boolean, now: Date): Result {
  const task = doc.tasks.find((t) => t.id === id);
  if (!task) throw new RuleError('not-found');
  if (archived && isBossTask(doc, id)) throw new RuleError('boss-active');
  const today = todayOf(doc, now);
  let p = doc.profile;
  if (archived && task.isBoostedThisWeek && task.boostWeek === isoWeek(today)) {
    p = { ...p, weeklyBoosts: { ...p.weeklyBoosts, remaining: p.weeklyBoosts.remaining + 1 } };
  }
  const next: Task = archived
    ? { ...task, isArchived: true, isBoostedThisWeek: false, boostWeek: null }
    : {
        ...task,
        isArchived: false,
        // A recurring task comes back due today rather than on a date long gone.
        nextDueDate: task.nextDueDate && task.nextDueDate < today && task.scheduleMode !== 'ONE_OFF' ? today : task.nextDueDate,
      };
  return {
    doc: {
      ...doc,
      profile: p,
      tasks: doc.tasks.map((t) => (t.id === id ? next : t)),
      activeTimer: archived && doc.activeTimer?.taskId === id ? null : doc.activeTimer,
    },
    events: [],
    value: undefined,
  };
}

// ---------- ticks from the home-screen widget (not in the guide) ----------

/** A task ticked off outside the app, at the moment it was ticked. */
export interface OutsideTick {
  taskId: string;
  at: Date;
}

/**
 * Completes the tasks ticked off on the widget while the app was closed,
 * oldest first, each at the moment of its tick: the days before it are
 * settled first, so a tick at 23:50 counts for that day even when the
 * app opens the next morning. A tick that can no longer be counted (the
 * task archived or gone, a clock set back, or a scheduled task already
 * done that day) is let go. The value is the records made.
 */
export function applyOutsideTicks(doc: HabitualDoc, ticks: readonly OutsideTick[], now: Date, random: Random = noLuck): Result<CompletionRecord[]> {
  const events: EngineEvent[] = [];
  const records: CompletionRecord[] = [];
  for (const tick of [...ticks].sort((a, b) => a.at.getTime() - b.at.getTime())) {
    const at = tick.at.getTime() > now.getTime() ? now : tick.at;
    const settled = reconcile(doc, at, random);
    doc = settled.doc;
    events.push(...settled.events);
    const task = doc.tasks.find((t) => t.id === tick.taskId);
    if (!task) continue;
    if (task.scheduleMode !== 'REPEATABLE_ANYTIME' && task.lastCompletedDate === ledgerToday(doc, at)) continue;
    try {
      const done = completeTask(doc, tick.taskId, {}, at);
      doc = done.doc;
      events.push(...done.events);
      records.push(done.value.record);
    } catch (err) {
      if (!(err instanceof RuleError)) throw err;
    }
  }
  return { doc, events, value: records };
}

// ---------- skipping and snoozing (not in the guide) ----------

/** A recurring task that has fallen due can be skipped: this time is let go, without XP. */
export function canSkip(task: Task, today: LocalDate): boolean {
  return !task.isArchived && (task.scheduleMode === 'FIXED' || task.scheduleMode === 'ROLLING') && task.nextDueDate !== null && task.nextDueDate <= today;
}

/** Any task with a due date can be moved to a later day. */
export function canSnooze(task: Task): boolean {
  return !task.isArchived && task.scheduleMode !== 'REPEATABLE_ANYTIME' && task.nextDueDate !== null;
}

/** Where a skipped task falls due next: its next calendar day, or a whole interval from today. */
export function dueAfterSkip(task: Task, today: LocalDate): LocalDate | null {
  const rule = task.scheduleRule;
  if (task.scheduleMode === 'FIXED' && rule && rule.kind !== 'rolling') return nextOccurrenceAfter(rule, today);
  if (task.scheduleMode === 'ROLLING') return addDays(today, rule?.kind === 'rolling' ? Math.max(1, rule.days) : 1);
  return null;
}

/**
 * Lets this time of a due recurring task go: no XP and no record, and it
 * falls due again as if it had been done today. Nothing else changes, so
 * skipping is honest: the skill still rusts and the day's goal still counts.
 * The value is the date it was due, for Undo.
 */
export function skipTask(doc: HabitualDoc, id: string, now: Date): Result<LocalDate> {
  const task = doc.tasks.find((t) => t.id === id);
  if (!task) throw new RuleError('not-found');
  const today = todayOf(doc, now);
  if (!canSkip(task, today)) throw new RuleError('not-due');
  const next = dueAfterSkip(task, today);
  return { doc: { ...doc, tasks: doc.tasks.map((t) => (t.id === id ? { ...t, nextDueDate: next } : t)) }, events: [], value: task.nextDueDate! };
}

/**
 * Moves a task's due date: forward for a snooze, or back to where it was
 * for Undo. The value is the date it had before.
 */
export function moveDueDate(doc: HabitualDoc, id: string, date: LocalDate): Result<LocalDate | null> {
  const task = doc.tasks.find((t) => t.id === id);
  if (!task) throw new RuleError('not-found');
  if (!canSnooze(task)) throw new RuleError('no-due-date');
  return { doc: { ...doc, tasks: doc.tasks.map((t) => (t.id === id ? { ...t, nextDueDate: date } : t)) }, events: [], value: task.nextDueDate };
}

/** Keeps a task at the top of its list on Today and in Tasks, or lets it go back in order. */
export function setTaskPinned(doc: HabitualDoc, id: string, pinned: boolean): Result {
  if (!doc.tasks.some((t) => t.id === id)) throw new RuleError('not-found');
  return { doc: { ...doc, tasks: doc.tasks.map((t) => (t.id === id ? { ...t, pinned } : t)) }, events: [], value: undefined };
}

export function toggleSubTask(doc: HabitualDoc, taskId: string, subTaskId: string): Result {
  const task = doc.tasks.find((t) => t.id === taskId);
  if (!task) throw new RuleError('not-found');
  const subTasks = task.subTasks.map((s) => (s.id === subTaskId ? { ...s, isCompleted: !s.isCompleted } : s));
  return { doc: { ...doc, tasks: doc.tasks.map((t) => (t.id === taskId ? { ...t, subTasks } : t)) }, events: [], value: undefined };
}

// ---------- the starter catalog (§4) ----------

/**
 * Adds starter tasks, making each domain's Skill the first time one of
 * its tasks is chosen. Tasks already added from the catalog are skipped.
 * Rolling tasks with a long interval are spread over their first
 * interval, so a fresh catalog doesn't fall due all on day one.
 */
export function addFromCatalog(doc: HabitualDoc, taskKeys: readonly string[], now: Date): Result<{ skills: number; tasks: number }> {
  const today = todayOf(doc, now);
  const have = new Set(doc.tasks.map((t) => t.catalogKey).filter(Boolean));
  const skills = [...doc.skills];
  const tasks = [...doc.tasks];
  let addedSkills = 0;
  let addedTasks = 0;
  let spread = 0;
  for (const domain of CATALOG) {
    for (const ct of domain.tasks) {
      if (!taskKeys.includes(ct.key) || have.has(ct.key)) continue;
      let skill = skills.find((s) => s.templateKey === domain.key && !s.isArchived) ?? skills.find((s) => s.templateKey === domain.key);
      if (!skill) {
        skill = makeSkill({ name: domain.name, icon: domain.icon, freshnessWindowDays: domain.freshnessDays, templateKey: domain.key }, today, now);
        skills.push(skill);
        addedSkills++;
      } else if (skill.isArchived) {
        const restored: Skill = { ...skill, isArchived: false, rustStatus: 'ACTIVE', pausedRustDaysAccrued: 0, lastActivityDate: today };
        skills[skills.indexOf(skill)] = restored;
        skill = restored;
      }
      const rule = ct.rule(today);
      let startDate: LocalDate | null = null;
      if (rule?.kind === 'rolling' && rule.days > 7) {
        // The golden ratio scatters the offsets evenly however many there are.
        spread++;
        startDate = addDays(today, Math.floor(((spread * 0.618034) % 1) * rule.days));
      }
      const task = makeTask(
        {
          skillId: skill.id,
          title: ct.title,
          notes: '',
          effortTier: ct.effortTier,
          timeXPConfig: { enabled: ct.timeMode !== null, mode: ct.timeMode ?? 'DURATION_ADDITIVE', estimatedMinutes: ct.estimatedMinutes, targetMinutes: ct.targetMinutes },
          scheduleMode: ct.scheduleMode,
          scheduleRule: rule,
          startDate,
          subTasks: [],
        },
        ct.key,
        today,
        now,
      );
      tasks.push(task);
      have.add(ct.key);
      addedTasks++;
    }
  }
  return { doc: { ...doc, skills, tasks }, events: [], value: { skills: addedSkills, tasks: addedTasks } };
}


// ---------- the built-in timer (§8.2.1) ----------

/** Starts the timer on a task. With another running, `replace` is needed: the screen asks first. */
export function startTaskTimer(doc: HabitualDoc, taskId: string, now: Date, replace = false, quickPicked = false): Result {
  const task = doc.tasks.find((t) => t.id === taskId);
  if (!task) throw new RuleError('not-found');
  if (task.isArchived) throw new RuleError('archived');
  if (doc.activeTimer && doc.activeTimer.taskId !== taskId && !replace) throw new RuleError('timer-busy');
  if (doc.activeTimer?.taskId === taskId) return { doc: { ...doc, activeTimer: resumeTimer(doc.activeTimer, now) }, events: [], value: undefined };
  return { doc: { ...doc, activeTimer: startTimer(taskId, now, quickPicked) }, events: [], value: undefined };
}

export function pauseTaskTimer(doc: HabitualDoc, now: Date): Result {
  if (!doc.activeTimer) throw new RuleError('no-timer');
  return { doc: { ...doc, activeTimer: pauseTimer(doc.activeTimer, now) }, events: [], value: undefined };
}

export function resumeTaskTimer(doc: HabitualDoc, now: Date): Result {
  if (!doc.activeTimer) throw new RuleError('no-timer');
  return { doc: { ...doc, activeTimer: resumeTimer(doc.activeTimer, now) }, events: [], value: undefined };
}

export function cancelTaskTimer(doc: HabitualDoc): Result {
  return { doc: doc.activeTimer ? { ...doc, activeTimer: null } : doc, events: [], value: undefined };
}

/** Completes the timed task with the timer's seconds: the one way to earn a Speed Bonus. */
export function finishTaskTimer(doc: HabitualDoc, now: Date): Result<Completion> {
  const timer = doc.activeTimer;
  if (!timer) throw new RuleError('no-timer');
  return completeTask(doc, timer.taskId, { durationSeconds: elapsedSeconds(timer, now), timerUsed: true, quickPicked: !!timer.quickPicked }, now);
}

/** Sets a tighter par after the calibration hint (§3.1); the run count starts again. */
export function tightenPar(doc: HabitualDoc, taskId: string, minutes: number): Result {
  const task = doc.tasks.find((t) => t.id === taskId);
  if (!task) throw new RuleError('not-found');
  const targetMinutes = Math.max(2, Math.round(minutes));
  return {
    doc: {
      ...doc,
      tasks: doc.tasks.map((t) => (t.id === taskId ? { ...t, parTightened: true, timeXPConfig: { ...t.timeXPConfig, targetMinutes, consecutiveMaxSpeedRuns: 0 } } : t)),
    },
    events: [],
    value: undefined,
  };
}

// ---------- Boss Projects (§7.3) ----------

/** Spends a Re-Roll Token on the active Boss Project. */
export function rerollBossProject(doc: HabitualDoc, now: Date, random: Random = Math.random): Result<string> {
  const result = rerollBoss(doc, now, random);
  if (!result) throw new RuleError('no-reroll');
  return { doc: result.doc, events: result.events, value: result.doc.bossProjectState.activeTaskId ?? '' };
}

/** Hard tasks a Boss could take, for the "tag a Hard task" banner. */
export const hasBossCandidates = (doc: HabitualDoc) => bossCandidates(doc).length > 0;

// ---------- achievements (§10) ----------

/**
 * Unlocks every achievement whose target has been reached, granting its
 * Title and Re-Roll Token once (the reward is latched, so an undo and a
 * redo never pay twice). Run after every change; a no-op returns the same
 * document.
 */
export function settleAchievements(doc: HabitualDoc, now: Date): Result<Achievement[]> {
  const locked = ACHIEVEMENTS.filter((a) => !doc.achievements[a.id]);
  if (!locked.length) return { doc, events: [], value: [] };
  const f = facts(doc, now);
  const reached = locked.filter((a) => progressOf(a, f) >= a.target);
  if (!reached.length) return { doc, events: [], value: [] };

  const events: EngineEvent[] = [];
  const achievements = { ...doc.achievements };
  let p = doc.profile;
  for (const a of reached) {
    events.push({ type: 'achievement', achievement: a });
    achievements[a.id] = { unlockedAt: iso(now), rewardGranted: true };
    if (a.rewardTitle) {
      const id = achievementTitleId(a);
      if (!p.unlockedTitleIds.includes(id)) p = { ...p, unlockedTitleIds: [...p.unlockedTitleIds, id] };
    }
    if (a.rewardReroll) p = grant(p, 'rerollTokens', 1, events);
  }
  const before = p;
  p = settleRanks(p, events);
  withLevelEvents(before, p, events);
  return { doc: { ...doc, achievements, profile: p }, events, value: reached };
}
