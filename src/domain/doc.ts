// ============================================================
// The Habitual document: a new one, and reading one back from disk or
// a save file. Reading is forgiving: anything missing gets its default,
// so an older save still opens, and the totals are checked against the
// completion ledger (build guide §1, "ledger-driven truth").
// ============================================================

import { MAX_DAY_END } from './dates';
import { cleanRule } from './schedule';
import { cleanReminders } from './engine-input';
import { RANKS } from './progression';
import { rankTitleId } from './titles';
import type {
  AchievementState,
  BackupFrequency,
  NotificationToggles,
  ActiveTimer,
  BossProjectHistoryEntry,
  BossProjectState,
  CompletionRecord,
  DailySummary,
  HabitualDoc,
  LifetimeStats,
  Settings,
  Skill,
  Task,
  ThemeSetting,
  UserProfile,
} from './types';

export const SCHEMA_VERSION = 1;
export const DEFAULT_DAILY_GOAL = 150;
export const MIN_DAILY_GOAL = 25;
export const MAX_DAILY_GOAL = 2000;

export const newId = (): string => globalThis.crypto.randomUUID();

export function emptyStats(): LifetimeStats {
  return {
    streakFreezesEarned: 0,
    streakFreezesUsed: 0,
    vacationDaysEarned: 0,
    vacationDaysTaken: 0,
    rerollTokensEarned: 0,
    overflowXP: 0,
    overflowCount: 0,
    rustRecoveries: 0,
    vacationsKept: 0,
    parTightenWins: 0,
    backupsExported: 0,
  };
}

export function emptyProfile(): UserProfile {
  return {
    totalProfileXP: 0,
    bonusXP: 0,
    highestRankReached: 1,
    paragonTiersRewarded: 0,
    equippedTitleId: null,
    unlockedTitleIds: [rankTitleId(RANKS[0]!)],
    activeDailyXPGoal: DEFAULT_DAILY_GOAL,
    pendingDailyXPGoal: null,
    pendingDailyXPGoalFrom: null,
    currentStreak: 0,
    longestStreak: 0,
    totalGoalMetDays: 0,
    firstStreakFreezeGranted: false,
    currentZeroRustStreak: 0,
    longestZeroRustStreak: 0,
    currentBossWinStreak: 0,
    longestBossWinStreak: 0,
    firstActivityDate: null,
    lastEvaluatedDate: null,
    lastActiveTimestamp: null,
    tokens: { streakFreezes: 0, vacationDays: 0, rerollTokens: 0 },
    weeklyBoosts: { remaining: RANKS[0]!.boosts, lastResetWeek: null },
    vacation: { isActive: false, startDate: null, endDate: null },
    stats: emptyStats(),
  };
}

export function emptyBoss(): BossProjectState {
  return {
    status: 'IDLE',
    activeTaskId: null,
    firstSpawnedAtTimestamp: null,
    spawnedAtTimestamp: null,
    expiresAtTimestamp: null,
    cooldownUntilWeek: null,
    dryWeeksCount: 0,
    rejectedTaskIds: [],
    lastRollWeek: null,
    awaitingHardTask: false,
    rerollsThisBoss: 0,
  };
}

export function emptyToggles(): NotificationToggles {
  return { dailyNudge: true, morningPlan: true, lastCall: true, rustWarnings: true, taskReminders: true, bossAlerts: true, quietHours: true };
}

export function emptySettings(): Settings {
  return {
    theme: 'system',
    onboarded: false,
    dailyNudgeTime: '19:00',
    morningPlanTime: '08:30',
    dayEndsAt: 0,
    quietHoursStart: '22:00',
    quietHoursEnd: '07:00',
    notificationToggles: emptyToggles(),
    autoBackup: 'daily',
    backupFolder: null,
    lastBackupAt: null,
    backupFailedAt: null,
    bossMediumFallback: false,
    lastReviewedWeek: null,
    seenTips: [],
    checkInHidden: null,
    deviceId: newId(),
  };
}

export function emptyDoc(): HabitualDoc {
  return {
    schemaVersion: SCHEMA_VERSION,
    profile: emptyProfile(),
    skills: [],
    tasks: [],
    completions: [],
    dailySummaries: [],
    bossProjectState: emptyBoss(),
    bossProjectHistory: [],
    activeTimer: null,
    achievements: {},
    settings: emptySettings(),
  };
}

// ---------- reading ----------

type Raw = Record<string, unknown>;
const obj = (v: unknown): Raw => (v && typeof v === 'object' && !Array.isArray(v) ? (v as Raw) : {});
const arr = (v: unknown): unknown[] => (Array.isArray(v) ? v : []);
const num = (v: unknown, fallback: number): number => (typeof v === 'number' && Number.isFinite(v) ? v : fallback);
const str = (v: unknown, fallback: string): string => (typeof v === 'string' ? v : fallback);
const strOrNull = (v: unknown): string | null => (typeof v === 'string' ? v : null);
const bool = (v: unknown, fallback = false): boolean => (typeof v === 'boolean' ? v : fallback);
const oneOf = <T extends string>(v: unknown, options: readonly T[], fallback: T): T => (options.includes(v as T) ? (v as T) : fallback);
const clamp = (n: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, n));

function readProfile(raw: unknown): UserProfile {
  const r = obj(raw);
  const base = emptyProfile();
  const tokens = obj(r.tokens);
  const boosts = obj(r.weeklyBoosts);
  const vacation = obj(r.vacation);
  const stats = obj(r.stats);
  const unlocked = arr(r.unlockedTitleIds).filter((x): x is string => typeof x === 'string');
  return {
    ...base,
    totalProfileXP: num(r.totalProfileXP, 0),
    bonusXP: num(r.bonusXP, 0),
    highestRankReached: clamp(num(r.highestRankReached, 1), 1, RANKS.length),
    paragonTiersRewarded: num(r.paragonTiersRewarded, 0),
    equippedTitleId: strOrNull(r.equippedTitleId),
    unlockedTitleIds: unlocked.length ? [...new Set(unlocked)] : base.unlockedTitleIds,
    activeDailyXPGoal: clamp(num(r.activeDailyXPGoal, DEFAULT_DAILY_GOAL), MIN_DAILY_GOAL, MAX_DAILY_GOAL),
    pendingDailyXPGoal: typeof r.pendingDailyXPGoal === 'number' ? r.pendingDailyXPGoal : null,
    pendingDailyXPGoalFrom: strOrNull(r.pendingDailyXPGoalFrom),
    currentStreak: num(r.currentStreak, 0),
    longestStreak: num(r.longestStreak, 0),
    totalGoalMetDays: num(r.totalGoalMetDays, 0),
    firstStreakFreezeGranted: bool(r.firstStreakFreezeGranted),
    currentZeroRustStreak: num(r.currentZeroRustStreak, 0),
    longestZeroRustStreak: num(r.longestZeroRustStreak, 0),
    currentBossWinStreak: num(r.currentBossWinStreak, 0),
    longestBossWinStreak: num(r.longestBossWinStreak, 0),
    firstActivityDate: strOrNull(r.firstActivityDate),
    lastEvaluatedDate: strOrNull(r.lastEvaluatedDate),
    lastActiveTimestamp: strOrNull(r.lastActiveTimestamp),
    tokens: {
      streakFreezes: clamp(num(tokens.streakFreezes, 0), 0, 3),
      vacationDays: clamp(num(tokens.vacationDays, 0), 0, 15),
      rerollTokens: clamp(num(tokens.rerollTokens, 0), 0, 3),
    },
    weeklyBoosts: { remaining: Math.max(0, num(boosts.remaining, base.weeklyBoosts.remaining)), lastResetWeek: strOrNull(boosts.lastResetWeek) },
    vacation: { isActive: bool(vacation.isActive), startDate: strOrNull(vacation.startDate), endDate: strOrNull(vacation.endDate) },
    stats: Object.fromEntries(Object.entries(emptyStats()).map(([k, v]) => [k, num(stats[k], v)])) as unknown as LifetimeStats,
  };
}

function readSkill(raw: unknown): Skill | null {
  const r = obj(raw);
  if (typeof r.id !== 'string' || typeof r.name !== 'string') return null;
  return {
    id: r.id,
    templateKey: strOrNull(r.templateKey),
    name: r.name,
    icon: str(r.icon, 'star'),
    isTemplate: bool(r.isTemplate),
    isArchived: bool(r.isArchived),
    totalSkillXP: num(r.totalSkillXP, 0),
    freshnessWindowDays: clamp(Math.round(num(r.freshnessWindowDays, 10)), 3, 30),
    rustStatus: oneOf(r.rustStatus, ['ACTIVE', 'AT_RISK', 'RUSTY'] as const, 'ACTIVE'),
    lastActivityDate: str(r.lastActivityDate, ''),
    pausedRustDaysAccrued: num(r.pausedRustDaysAccrued, 0),
    createdAt: str(r.createdAt, ''),
  };
}

function readTask(raw: unknown): Task | null {
  const r = obj(raw);
  if (typeof r.id !== 'string' || typeof r.skillId !== 'string' || typeof r.title !== 'string') return null;
  const mode = oneOf(r.scheduleMode, ['FIXED', 'ROLLING', 'REPEATABLE_ANYTIME', 'ONE_OFF'] as const, 'REPEATABLE_ANYTIME');
  const time = obj(r.timeXPConfig);
  return {
    id: r.id,
    skillId: r.skillId,
    catalogKey: strOrNull(r.catalogKey),
    title: r.title,
    notes: str(r.notes, ''),
    effortTier: oneOf(r.effortTier, ['EASY', 'MEDIUM', 'HARD'] as const, 'EASY'),
    timeXPConfig: {
      enabled: bool(time.enabled),
      mode: oneOf(time.mode, ['DURATION_ADDITIVE', 'DURATION_ONLY', 'SPEED_BONUS'] as const, 'DURATION_ADDITIVE'),
      estimatedMinutes: typeof time.estimatedMinutes === 'number' ? time.estimatedMinutes : null,
      targetMinutes: typeof time.targetMinutes === 'number' ? Math.max(2, time.targetMinutes) : null,
      consecutiveMaxSpeedRuns: num(time.consecutiveMaxSpeedRuns, 0),
    },
    scheduleMode: mode,
    scheduleRule: cleanRule(mode, r.scheduleRule),
    nextDueDate: strOrNull(r.nextDueDate),
    // Older saves kept one reminder, as reminderTime.
    reminderTimes: cleanReminders(Array.isArray(r.reminderTimes) ? r.reminderTimes : typeof r.reminderTime === 'string' ? [r.reminderTime] : []),
    pinned: bool(r.pinned),
    isBoostedThisWeek: bool(r.isBoostedThisWeek),
    boostWeek: strOrNull(r.boostWeek),
    subTasks: arr(r.subTasks)
      .map(obj)
      .filter((s) => typeof s.id === 'string' && typeof s.title === 'string')
      .map((s) => ({ id: s.id as string, title: s.title as string, isCompleted: bool(s.isCompleted) })),
    isArchived: bool(r.isArchived),
    lastCompletedDate: strOrNull(r.lastCompletedDate),
    ...(r.parTightened === true ? { parTightened: true } : {}),
    createdAt: str(r.createdAt, ''),
  };
}

const time = (v: unknown, fallback: string) => (typeof v === 'string' && /^([01]\d|2[0-3]):[0-5]\d$/.test(v) ? v : fallback);

function readSettings(raw: unknown): Settings {
  const r = obj(raw);
  const base = emptySettings();
  const toggles = obj(r.notificationToggles);
  return {
    theme: oneOf<ThemeSetting>(r.theme, ['system', 'light', 'dark'], 'system'),
    onboarded: bool(r.onboarded),
    dailyNudgeTime: time(r.dailyNudgeTime, base.dailyNudgeTime),
    morningPlanTime: time(r.morningPlanTime, base.morningPlanTime),
    dayEndsAt: typeof r.dayEndsAt === 'number' && Number.isInteger(r.dayEndsAt) ? Math.min(MAX_DAY_END, Math.max(0, r.dayEndsAt)) : 0,
    quietHoursStart: time(r.quietHoursStart, base.quietHoursStart),
    quietHoursEnd: time(r.quietHoursEnd, base.quietHoursEnd),
    notificationToggles: Object.fromEntries(Object.entries(emptyToggles()).map(([k, v]) => [k, bool(toggles[k], v)])) as unknown as NotificationToggles,
    autoBackup: oneOf<BackupFrequency>(r.autoBackup, ['off', 'daily', 'weekly', 'monthly'], 'daily'),
    backupFolder: typeof obj(r.backupFolder).uri === 'string' ? { uri: obj(r.backupFolder).uri as string, name: str(obj(r.backupFolder).name, '') } : null,
    lastBackupAt: strOrNull(r.lastBackupAt),
    backupFailedAt: strOrNull(r.backupFailedAt),
    bossMediumFallback: bool(r.bossMediumFallback),
    lastReviewedWeek: typeof r.lastReviewedWeek === 'string' && /^\d{4}-W\d{2}$/.test(r.lastReviewedWeek) ? r.lastReviewedWeek : null,
    seenTips: arr(r.seenTips).filter((x): x is string => typeof x === 'string'),
    checkInHidden: typeof r.checkInHidden === 'string' ? r.checkInHidden : null,
    deviceId: str(r.deviceId, base.deviceId),
  };
}

function readAchievements(raw: unknown): Record<string, AchievementState> {
  const out: Record<string, AchievementState> = {};
  for (const [id, v] of Object.entries(obj(raw))) {
    const a = obj(v);
    if (typeof a.unlockedAt === 'string') out[id] = { unlockedAt: a.unlockedAt, rewardGranted: bool(a.rewardGranted) };
  }
  return out;
}

function readRecord(raw: unknown): CompletionRecord | null {
  const r = obj(raw);
  if (typeof r.id !== 'string' || typeof r.taskId !== 'string' || typeof r.localDate !== 'string') return null;
  // Records are written whole by this app; trust the shape, defaulting what an older save lacks.
  const defaults: Partial<CompletionRecord> = {
    taskTitleSnapshot: '',
    timerUsed: false,
    previousSkillRustStatus: 'ACTIVE',
    previousSkillRustDays: 0,
    previousTaskLastCompletedDate: null,
    previousTaskArchived: false,
    previousSubTasks: [],
    previousConsecutiveMaxSpeedRuns: 0,
    subTaskTotalSnapshot: 0,
    previousBossState: null,
    previousBossWinStreak: 0,
    previousLongestBossWinStreak: 0,
  };
  return { ...(Object.assign(defaults, r) as CompletionRecord), totalXPAwarded: num(r.totalXPAwarded, 0), isUndone: bool(r.isUndone) };
}

function readSummary(raw: unknown): DailySummary | null {
  const r = obj(raw);
  if (typeof r.date !== 'string') return null;
  return {
    date: r.date,
    xpEarned: num(r.xpEarned, 0),
    dailyGoalTarget: num(r.dailyGoalTarget, DEFAULT_DAILY_GOAL),
    tasksCompleted: num(r.tasksCompleted, 0),
    minutesLogged: num(r.minutesLogged, 0),
    dayOutcome: oneOf(r.dayOutcome, ['GOAL_MET', 'STREAK_FROZEN', 'VACATION', 'MISSED'] as const, 'MISSED'),
    rustySkillCountAtEndOfDay: num(r.rustySkillCountAtEndOfDay, 0),
    distinctSkillsUsedCount: num(r.distinctSkillsUsedCount, 0),
  };
}

function readBoss(raw: unknown): BossProjectState {
  const r = obj(raw);
  return {
    ...emptyBoss(),
    status: oneOf(r.status, ['IDLE', 'ACTIVE', 'COOLDOWN'] as const, 'IDLE'),
    activeTaskId: strOrNull(r.activeTaskId),
    firstSpawnedAtTimestamp: strOrNull(r.firstSpawnedAtTimestamp) ?? strOrNull(r.spawnedAtTimestamp),
    spawnedAtTimestamp: strOrNull(r.spawnedAtTimestamp),
    expiresAtTimestamp: strOrNull(r.expiresAtTimestamp),
    cooldownUntilWeek: strOrNull(r.cooldownUntilWeek),
    dryWeeksCount: num(r.dryWeeksCount, 0),
    rejectedTaskIds: arr(r.rejectedTaskIds).filter((x): x is string => typeof x === 'string'),
    lastRollWeek: strOrNull(r.lastRollWeek),
    awaitingHardTask: bool(r.awaitingHardTask),
    rerollsThisBoss: num(r.rerollsThisBoss, 0),
  };
}

function readHistory(raw: unknown): BossProjectHistoryEntry | null {
  const r = obj(raw);
  if (typeof r.id !== 'string' || typeof r.taskId !== 'string') return null;
  return {
    id: r.id,
    taskId: r.taskId,
    taskTitleSnapshot: str(r.taskTitleSnapshot, ''),
    spawnedAtTimestamp: str(r.spawnedAtTimestamp, ''),
    expiresAtTimestamp: str(r.expiresAtTimestamp, ''),
    endedAtTimestamp: str(r.endedAtTimestamp, ''),
    outcome: oneOf(r.outcome, ['DEFEATED', 'EXPIRED'] as const, 'EXPIRED'),
    rerollsUsed: num(r.rerollsUsed, 0),
    recordId: strOrNull(r.recordId),
    isUndone: bool(r.isUndone),
  };
}

function readTimer(raw: unknown): ActiveTimer | null {
  const r = obj(raw);
  if (typeof r.taskId !== 'string' || typeof r.startedAtTimestamp !== 'string') return null;
  return {
    taskId: r.taskId,
    state: oneOf(r.state, ['RUNNING', 'PAUSED'] as const, 'PAUSED'),
    startedAtTimestamp: r.startedAtTimestamp,
    accumulatedSeconds: Math.max(0, num(r.accumulatedSeconds, 0)),
    ...(r.quickPicked === true ? { quickPicked: true } : {}),
  };
}

/** Brings any stored document up to this version. Throws if it isn't a Habitual document at all. */
export function migrate(raw: unknown): HabitualDoc {
  const r = obj(raw);
  if (!('profile' in r) || !Array.isArray(r.skills)) throw new Error('Not a Habitual document');
  const doc: HabitualDoc = {
    schemaVersion: SCHEMA_VERSION,
    profile: readProfile(r.profile),
    skills: arr(r.skills).map(readSkill).filter((x): x is Skill => !!x),
    tasks: arr(r.tasks).map(readTask).filter((x): x is Task => !!x),
    completions: arr(r.completions).map(readRecord).filter((x): x is CompletionRecord => !!x),
    dailySummaries: arr(r.dailySummaries).map(readSummary).filter((x): x is DailySummary => !!x),
    bossProjectState: readBoss(r.bossProjectState),
    bossProjectHistory: arr(r.bossProjectHistory).map(readHistory).filter((x): x is BossProjectHistoryEntry => !!x),
    activeTimer: readTimer(r.activeTimer),
    achievements: readAchievements(r.achievements),
    settings: readSettings(r.settings),
  };
  return auditTotals(doc);
}

/**
 * Re-derives every skill's XP and the profile's XP from the completion
 * ledger, so a total can never drift from the history it sums.
 */
export function auditTotals(doc: HabitualDoc): HabitualDoc {
  const perSkill = new Map<string, number>();
  let total = 0;
  for (const r of doc.completions) {
    if (r.isUndone) continue;
    perSkill.set(r.skillId, (perSkill.get(r.skillId) ?? 0) + r.totalXPAwarded);
    total += r.totalXPAwarded;
  }
  const profileXP = total + doc.profile.bonusXP;
  const skillsDrift = doc.skills.some((s) => s.totalSkillXP !== (perSkill.get(s.id) ?? 0));
  if (!skillsDrift && profileXP === doc.profile.totalProfileXP) return doc;
  return {
    ...doc,
    profile: { ...doc.profile, totalProfileXP: profileXP },
    skills: doc.skills.map((s) => ({ ...s, totalSkillXP: perSkill.get(s.id) ?? 0 })),
  };
}
