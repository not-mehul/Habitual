// ============================================================
// The data model (build guide §2). Everything Habitual keeps is one
// document of these records, written to the app's private storage.
// ============================================================

import type { IsoWeek, LocalDate } from './dates';

export type EffortTier = 'EASY' | 'MEDIUM' | 'HARD';
export type TimeXPMode = 'DURATION_ADDITIVE' | 'DURATION_ONLY' | 'SPEED_BONUS';
export type ScheduleMode = 'FIXED' | 'ROLLING' | 'REPEATABLE_ANYTIME' | 'ONE_OFF';
export type RustStatus = 'ACTIVE' | 'AT_RISK' | 'RUSTY';
export type DayOutcome = 'GOAL_MET' | 'STREAK_FROZEN' | 'VACATION' | 'MISSED';
export type ThemeSetting = 'system' | 'light' | 'dark';

/**
 * When a FIXED task falls due (§8.1). Day of month 29–31 is clamped to the
 * month's last day, so 31 means "the end of the month".
 */
export type FixedRule =
  | { kind: 'daily' }
  /** On these weekdays, 0 = Sunday … 6 = Saturday. */
  | { kind: 'weekdays'; days: number[] }
  /** Every `interval` weeks on `day`, counted from the week of `anchor`. */
  | { kind: 'weeks'; interval: number; day: number; anchor: LocalDate }
  /** On `day` every `interval` months, counted from `anchor`'s month (yearly is 12). */
  | { kind: 'monthly'; day: number; interval: number; anchor: LocalDate };

export type ScheduleRule = FixedRule | { kind: 'rolling'; days: number };

export interface SubTask {
  id: string;
  title: string;
  isCompleted: boolean;
}

export interface TimeXPConfig {
  enabled: boolean;
  mode: TimeXPMode;
  /** For the Energy Filter, and the minutes an untimed DURATION_* completion is credited with. */
  estimatedMinutes: number | null;
  /** Par time for SPEED_BONUS, at least 2 minutes. */
  targetMinutes: number | null;
  consecutiveMaxSpeedRuns: number;
}

export interface Skill {
  id: string;
  /** The starter catalog domain it came from, or null if built by hand. */
  templateKey: string | null;
  name: string;
  /** An icon name from domain/icons.ts. */
  icon: string;
  isTemplate: boolean;
  isArchived: boolean;
  totalSkillXP: number;
  /** Days without a completion before it turns Rusty, 3–30. */
  freshnessWindowDays: number;
  rustStatus: RustStatus;
  lastActivityDate: LocalDate;
  pausedRustDaysAccrued: number;
  createdAt: string;
}

export interface Task {
  id: string;
  skillId: string;
  /** The starter catalog task it came from, so "Add from catalog" doesn't offer it twice. */
  catalogKey: string | null;
  title: string;
  notes: string;
  effortTier: EffortTier;
  timeXPConfig: TimeXPConfig;
  scheduleMode: ScheduleMode;
  scheduleRule: ScheduleRule | null;
  nextDueDate: LocalDate | null;
  /** HH:MM times, up to three, for reminders on the day it falls due. */
  reminderTimes: string[];
  /** Kept at the top of its list on Today and in Tasks. */
  pinned: boolean;
  isBoostedThisWeek: boolean;
  /** The ISO week the boost was applied in, so a refund is only given within it. */
  boostWeek: IsoWeek | null;
  subTasks: SubTask[];
  isArchived: boolean;
  lastCompletedDate: LocalDate | null;
  /** Its par was tightened after the hint and not yet beaten since. */
  parTightened?: boolean;
  createdAt: string;
}

/** One completion, append-only (§2.6). Undo marks it, never removes it. */
export interface CompletionRecord {
  id: string;
  taskId: string;
  skillId: string;
  /** Snapshot of the task's title, so history reads well after a rename. */
  taskTitleSnapshot: string;
  completedAtTimestamp: string;
  localDate: LocalDate;
  effortTierSnapshot: EffortTier;
  scheduleModeSnapshot: ScheduleMode;
  timeXPModeSnapshot: TimeXPMode | 'NONE';
  durationSecondsLogged: number;
  /** True when the seconds came from the built-in timer rather than an estimate. */
  timerUsed: boolean;
  targetMinutesSnapshot: number | null;
  beatTargetTime: boolean;
  hitMaxSpeedCap: boolean;
  subTaskCountSnapshot: number;
  /** All the task's sub-tasks at completion, done or not. */
  subTaskTotalSnapshot: number;
  wasQuickPicked: boolean;
  baseXP: number;
  timeXP: number;
  multiplierApplied: number;
  totalXPAwarded: number;
  wasBoosted: boolean;
  wasBossProject: boolean;
  clearedSkillRust: boolean;
  // What the completion changed, for an exact undo (§8.3).
  previousDueDateSnapshot: LocalDate | null;
  previousSkillLastActivityDate: LocalDate | null;
  previousSkillRustStatus: RustStatus;
  previousSkillRustDays: number;
  previousTaskLastCompletedDate: LocalDate | null;
  previousTaskArchived: boolean;
  previousSubTasks: SubTask[];
  previousConsecutiveMaxSpeedRuns: number;
  /** The Boss Project as it stood before this completion defeated it, so Undo can bring it back. */
  previousBossState: BossProjectState | null;
  previousBossWinStreak: number;
  previousLongestBossWinStreak: number;
  isUndone: boolean;
}

/** The one running stopwatch (§2.4), kept on disk so it survives a restart. */
export interface ActiveTimer {
  taskId: string;
  state: 'RUNNING' | 'PAUSED';
  /** When the current running segment began. */
  startedAtTimestamp: string;
  /** Seconds from earlier, paused segments. */
  accumulatedSeconds: number;
  /** Started from Quick Pick, so the completion counts as picked. */
  quickPicked?: boolean;
}

/** One Boss Project from spawn to its end, for the analytics and the Boss Slayer feats. */
export interface BossProjectHistoryEntry {
  id: string;
  taskId: string;
  taskTitleSnapshot: string;
  spawnedAtTimestamp: string;
  /** The end of its last 168-hour window. */
  expiresAtTimestamp: string;
  endedAtTimestamp: string;
  outcome: 'DEFEATED' | 'EXPIRED';
  /** Re-Roll Tokens spent on this Boss before it ended. */
  rerollsUsed: number;
  /** The completion that defeated it. */
  recordId: string | null;
  isUndone: boolean;
}

export interface DailySummary {
  date: LocalDate;
  xpEarned: number;
  dailyGoalTarget: number;
  tasksCompleted: number;
  minutesLogged: number;
  dayOutcome: DayOutcome;
  rustySkillCountAtEndOfDay: number;
  distinctSkillsUsedCount: number;
}

export interface Tokens {
  streakFreezes: number;
  vacationDays: number;
  rerollTokens: number;
}

/** Lifetime counters for the analytics suite (§11) that the ledger alone can't recover. */
export interface LifetimeStats {
  streakFreezesEarned: number;
  streakFreezesUsed: number;
  vacationDaysEarned: number;
  vacationDaysTaken: number;
  rerollTokensEarned: number;
  overflowXP: number;
  overflowCount: number;
  rustRecoveries: number;
  /** Vacations that ended with the streak still standing (Guilt-Free Rest). */
  vacationsKept: number;
  /** Par times tightened after the hint and then beaten (Raising the Bar). */
  parTightenWins: number;
  /** Backups exported (Safe & Sound); export arrives in phase 5. */
  backupsExported: number;
}

export interface Vacation {
  isActive: boolean;
  startDate: LocalDate | null;
  endDate: LocalDate | null;
}

export interface UserProfile {
  /** Lifetime XP: every non-undone completion plus overflow bonuses. */
  totalProfileXP: number;
  /** XP from token overflow (§5.2), which belongs to no skill or completion. */
  bonusXP: number;
  /** The highest Milestone Rank ever reached (1–25); its rewards are latched. */
  highestRankReached: number;
  /** Paragon tiers past Level 250 whose reward was granted. */
  paragonTiersRewarded: number;
  equippedTitleId: string | null;
  unlockedTitleIds: string[];
  activeDailyXPGoal: number;
  pendingDailyXPGoal: number | null;
  /** The first date the pending goal applies to (the day after it was set). */
  pendingDailyXPGoalFrom: LocalDate | null;
  currentStreak: number;
  longestStreak: number;
  totalGoalMetDays: number;
  /** True once the onboarding Streak Freeze for a first 3-day streak was given. */
  firstStreakFreezeGranted: boolean;
  currentZeroRustStreak: number;
  longestZeroRustStreak: number;
  currentBossWinStreak: number;
  longestBossWinStreak: number;
  firstActivityDate: LocalDate | null;
  lastEvaluatedDate: LocalDate | null;
  lastActiveTimestamp: string | null;
  tokens: Tokens;
  weeklyBoosts: { remaining: number; lastResetWeek: IsoWeek | null };
  vacation: Vacation;
  stats: LifetimeStats;
}

/** The Boss Project engine (§2.5, §7). */
export interface BossProjectState {
  status: 'IDLE' | 'ACTIVE' | 'COOLDOWN';
  activeTaskId: string | null;
  /** When this Boss first spawned; a re-roll restarts the window but not this. */
  firstSpawnedAtTimestamp: string | null;
  spawnedAtTimestamp: string | null;
  expiresAtTimestamp: string | null;
  cooldownUntilWeek: IsoWeek | null;
  dryWeeksCount: number;
  rejectedTaskIds: string[];
  lastRollWeek: IsoWeek | null;
  /** A spawn rolled but no Hard task was there to take it: it spawns as soon as one is. */
  awaitingHardTask: boolean;
  /** Re-Roll Tokens spent on the current Boss. */
  rerollsThisBoss: number;
}

/** The alert categories (§9, and the check-ins), each on or off. */
export interface NotificationToggles {
  dailyNudge: boolean;
  /** What's due today and the quickest way in, each morning there's something due. */
  morningPlan: boolean;
  /** In the day's last hours, while the goal is open and a streak rides on it. */
  lastCall: boolean;
  rustWarnings: boolean;
  taskReminders: boolean;
  bossAlerts: boolean;
  /** Holds every alert inside quiet hours until they end. */
  quietHours: boolean;
}

export type BackupFrequency = 'off' | 'daily' | 'weekly' | 'monthly';

export interface Settings {
  theme: ThemeSetting;
  /** Set once the first-run flow is finished. */
  onboarded: boolean;
  /** HH:MM, when the Daily XP Goal nudge fires if the goal is unmet. */
  dailyNudgeTime: string;
  /** HH:MM, when the morning plan arrives. */
  morningPlanTime: string;
  /** Hours after midnight the day ends (0–4): until then, the small hours count as the day before. */
  dayEndsAt: number;
  quietHoursStart: string;
  quietHoursEnd: string;
  notificationToggles: NotificationToggles;
  // Backup (as Ledger has it). These describe this phone, so a restore keeps them.
  autoBackup: BackupFrequency;
  /** The backup folder (Android), reached through the picker's lasting permission. */
  backupFolder: { uri: string; name: string } | null;
  /** ISO time of the last backup to the folder. */
  lastBackupAt: string | null;
  /** ISO time of the last backup that failed, until one succeeds. */
  backupFailedAt: string | null;
  /** With no Hard task, a Medium one can become the Boss (the guide's optional fallback). */
  bossMediumFallback: boolean;
  /** The last week whose review was seen, so each is offered once. */
  lastReviewedWeek: IsoWeek | null;
  /** The one-time tips already shown (rust, boss, freeze…). */
  seenTips: string[];
  /** Today's check-in hidden with "Later", as `date:kind`, so it stays hidden until the day or its kind changes. */
  checkInHidden: string | null;
  /** This install, so a backup can tell another phone's file from its own. */
  deviceId: string;
}

/** An unlocked accomplishment (§2.8). Its definition lives in domain/achievements.ts. */
export interface AchievementState {
  unlockedAt: string;
  /** Latched once its reward is given, so an undo and a redo never pay twice. */
  rewardGranted: boolean;
}

export interface HabitualDoc {
  schemaVersion: number;
  profile: UserProfile;
  skills: Skill[];
  tasks: Task[];
  completions: CompletionRecord[];
  dailySummaries: DailySummary[];
  bossProjectState: BossProjectState;
  bossProjectHistory: BossProjectHistoryEntry[];
  activeTimer: ActiveTimer | null;
  /** Unlocked achievements by id. */
  achievements: Record<string, AchievementState>;
  settings: Settings;
}
