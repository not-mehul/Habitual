// ============================================================
// The analytics suite (build guide §11), worked out on the phone from the
// completion ledger, the daily summaries and the Boss history. Undone
// completions never count.
// ============================================================

import { ACHIEVEMENTS, CATEGORIES, type Rarity } from './achievements';
import { addDays, daysBetween, isoWeek, todayOf, parts, weekday, type IsoWeek, type LocalDate } from './dates';
import { days, facts, type Day } from './facts';
import { BOSS_MULTIPLIER, masteryTier, prestigeStars, skillLevel } from './progression';
import type { CompletionRecord, EffortTier, HabitualDoc, ScheduleMode } from './types';

export type HeatState = 'MET_1' | 'MET_2' | 'MET_3' | 'PARTIAL' | 'FROZEN' | 'VACATION' | 'NONE';

export interface HeatCell {
  date: LocalDate;
  state: HeatState;
  xp: number;
  goal: number;
  /** After today: drawn empty. */
  future: boolean;
}

/** One cell per day for the last `weeks` weeks, Monday-first columns ending this week. */
export function heatmap(list: Day[], today: LocalDate, weeks = 53): HeatCell[] {
  const byDay = new Map(list.map((d) => [d.date, d]));
  const end = addDays(today, 6 - ((weekday(today) + 6) % 7)); // this week's Sunday
  const start = addDays(end, -(weeks * 7 - 1));
  const out: HeatCell[] = [];
  for (let i = 0; i < weeks * 7; i++) {
    const date = addDays(start, i);
    const d = byDay.get(date);
    const xp = d?.xp ?? 0;
    const goal = d?.goal ?? 0;
    let state: HeatState = 'NONE';
    if (d?.outcome === 'GOAL_MET') state = xp >= 2 * goal ? 'MET_3' : xp >= 1.5 * goal ? 'MET_2' : 'MET_1';
    else if (d?.outcome === 'STREAK_FROZEN') state = 'FROZEN';
    else if (d?.outcome === 'VACATION') state = 'VACATION';
    else if (xp > 0) state = 'PARTIAL';
    out.push({ date, state, xp, goal, future: date > today });
  }
  return out;
}

export interface Share {
  key: string;
  label: string;
  count: number;
  xp: number;
  /** Of the total XP, 0–1. */
  share: number;
}

export interface Ranked {
  label: string;
  value: number;
}

export interface PersonalRecord {
  value: number;
  /** The date, ISO week or task it was set on. */
  when: string;
}

export interface Analytics {
  heat: HeatCell[];
  xp: { today: number; week: number; month30: number; thisMonth: number; thisYear: number; all: number };
  averages: { d7: number; d30: number; d90: number };
  skills: (Share & { level: number; tier: string; stars: number })[];
  tiers: Share[];
  modes: Share[];
  time: {
    timerHoursAll: number;
    timerHours30: number;
    perSkill: Ranked[];
    /** Average logged minutes per completion with time, by tier. */
    perTier: Ranked[];
  };
  speed: { bonuses: number; attempts: number; beatRate: number; bonusXP: number; savedHours: number; avgSavedPct: number };
  /** Average completions and XP on each weekday, Monday first. */
  weekdays: { label: number; completions: number; xp: number }[];
  /** Completions by time of day: morning, afternoon, evening, late night. */
  dayparts: number[];
  topTasks: Ranked[];
  topBoosted: Ranked[];
  streaks: {
    current: number;
    longest: number;
    average: number;
    goalDays: number;
    hitRate30: number;
    hitRate90: number;
    hitRateAll: number;
  };
  economy: {
    freezesEarned: number;
    freezesUsed: number;
    vacationEarned: number;
    vacationTaken: number;
    overflowXP: number;
    rerollsEarned: number;
    rerollsSpent: number;
  };
  rust: { rustyNow: number; recoveries: number; zeroRustNow: number; zeroRustLongest: number };
  boss: { spawned: number; defeated: number; expired: number; winRate: number; streak: number; longestStreak: number; bonusXP: number; avgHoursToDefeat: number | null };
  badges: {
    unlocked: number;
    total: number;
    perCategory: { key: string; name: string; unlocked: number; total: number }[];
    perTier: { tier: Rarity; unlocked: number; total: number }[];
    hiddenFound: number;
    hiddenTotal: number;
  };
  records: {
    bestDay: PersonalRecord | null;
    bestWeek: PersonalRecord | null;
    mostTasks: PersonalRecord | null;
    mostSkills: PersonalRecord | null;
    longestSession: (PersonalRecord & { task: string }) | null;
    bestSpeedBonus: (PersonalRecord & { task: string }) | null;
    bestUnderPar: (PersonalRecord & { task: string }) | null;
    fastestBossHours: PersonalRecord | null;
  };
}

const TIERS: EffortTier[] = ['EASY', 'MEDIUM', 'HARD'];
const MODES: ScheduleMode[] = ['FIXED', 'ROLLING', 'REPEATABLE_ANYTIME', 'ONE_OFF'];
const RARITIES: Rarity[] = ['BRONZE', 'SILVER', 'GOLD', 'PLATINUM', 'MYTHIC'];
const sum = (rs: readonly CompletionRecord[]) => rs.reduce((n, r) => n + r.totalXPAwarded, 0);
const ratio = (a: number, b: number) => (b > 0 ? a / b : 0);
const round1 = (n: number) => Math.round(n * 10) / 10;

function best<T>(items: readonly T[], value: (t: T) => number): T | null {
  let top: T | null = null;
  let topValue = -Infinity;
  for (const item of items) {
    const v = value(item);
    if (v > topValue) {
      top = item;
      topValue = v;
    }
  }
  return top && topValue > 0 ? top : null;
}

function topCounts(records: readonly CompletionRecord[], limit = 10): Ranked[] {
  const counts = new Map<string, { label: string; value: number }>();
  for (const r of records) {
    const c = counts.get(r.taskId) ?? { label: r.taskTitleSnapshot, value: 0 };
    c.value++;
    c.label = r.taskTitleSnapshot || c.label;
    counts.set(r.taskId, c);
  }
  return [...counts.values()].sort((a, b) => b.value - a.value || a.label.localeCompare(b.label)).slice(0, limit);
}

export function analytics(doc: HabitualDoc, now: Date, labels: { tier: (t: EffortTier) => string; mode: (m: ScheduleMode) => string }): Analytics {
  const today = todayOf(doc, now);
  const live = doc.completions.filter((r) => !r.isUndone);
  const list = days(doc, now);
  const f = facts(doc, now);
  const p = doc.profile;
  const total = sum(live);
  const since = (n: number) => live.filter((r) => daysBetween(r.localDate, today) < n);
  const { year } = parts(today);
  const monthPrefix = today.slice(0, 7);

  // Daily averages over windows of finished days and today.
  const avg = (n: number) => {
    const first = p.firstActivityDate;
    const span = first ? Math.min(n, daysBetween(first, today) + 1) : 0;
    return span > 0 ? Math.round(sum(since(n)) / span) : 0;
  };

  const share = (key: string, label: string, rs: CompletionRecord[]): Share => ({ key, label, count: rs.length, xp: sum(rs), share: ratio(sum(rs), total) });

  const timed = live.filter((r) => r.timerUsed);
  const withTime = live.filter((r) => r.durationSecondsLogged > 0);
  const speedTries = live.filter((r) => r.timeXPModeSnapshot === 'SPEED_BONUS' && r.timerUsed);
  const beat = speedTries.filter((r) => r.beatTargetTime);
  const savedPct = beat.map((r) => ratio((r.targetMinutesSnapshot ?? 0) * 60 - r.durationSecondsLogged, (r.targetMinutesSnapshot ?? 0) * 60));

  // Weekdays, Monday first: averages over how many of that weekday have passed.
  const weekdays = [1, 2, 3, 4, 5, 6, 0].map((dow) => {
    const these = list.filter((d) => weekday(d.date) === dow);
    return {
      label: dow,
      completions: round1(ratio(these.reduce((n, d) => n + d.completions, 0), these.length)),
      xp: Math.round(ratio(these.reduce((n, d) => n + d.xp, 0), these.length)),
    };
  });
  const dayparts = [0, 0, 0, 0];
  for (const r of live) {
    const h = new Date(r.completedAtTimestamp).getHours();
    dayparts[h >= 5 && h < 12 ? 0 : h >= 12 && h < 17 ? 1 : h >= 17 && h < 22 ? 2 : 3]!++;
  }

  // Streak lengths as they ran, for the average.
  const lengths: number[] = [];
  let run = 0;
  for (const d of list) {
    if (d.outcome === 'GOAL_MET') run++;
    else if (d.outcome === 'MISSED') {
      if (run) lengths.push(run);
      run = 0;
    }
  }
  if (run) lengths.push(run);
  const hitRate = (n: number | null) => {
    const window = list.filter((d) => (n === null || daysBetween(d.date, today) < n) && d.outcome !== 'VACATION' && (!d.isToday || d.outcome === 'GOAL_MET'));
    return ratio(window.filter((d) => d.outcome === 'GOAL_MET').length, window.length);
  };

  const history = doc.bossProjectHistory.filter((h) => !h.isUndone);
  const defeated = history.filter((h) => h.outcome === 'DEFEATED');
  const expired = history.filter((h) => h.outcome === 'EXPIRED');
  const bossRecords = live.filter((r) => r.wasBossProject);
  const rerollsSpent = history.reduce((n, h) => n + h.rerollsUsed, 0) + (doc.bossProjectState.status === 'ACTIVE' ? doc.bossProjectState.rerollsThisBoss : 0);
  const spawned = history.length + (doc.bossProjectState.status === 'ACTIVE' ? 1 : 0);

  const weekXP = new Map<IsoWeek, number>();
  for (const r of live) weekXP.set(isoWeek(r.localDate), (weekXP.get(isoWeek(r.localDate)) ?? 0) + r.totalXPAwarded);
  const bestWeek = best([...weekXP], ([, xp]) => xp);
  const bestDay = best(list, (d) => d.xp);
  const mostTasks = best(list, (d) => d.distinctTasks);
  const mostSkills = best(list, (d) => d.distinctSkills);
  const session = best(timed, (r) => r.durationSecondsLogged);
  const speedTop = best(beat, (r) => r.timeXP);
  const underPar = best(beat, (r) => ratio((r.targetMinutesSnapshot ?? 0) * 60 - r.durationSecondsLogged, (r.targetMinutesSnapshot ?? 0) * 60));

  const unlocked = (pred: (a: (typeof ACHIEVEMENTS)[number]) => boolean) => ACHIEVEMENTS.filter((a) => pred(a) && doc.achievements[a.id]).length;

  return {
    heat: heatmap(list, today),
    xp: {
      today: sum(live.filter((r) => r.localDate === today)),
      week: sum(since(7)),
      month30: sum(since(30)),
      thisMonth: sum(live.filter((r) => r.localDate.startsWith(monthPrefix))),
      thisYear: sum(live.filter((r) => r.localDate.startsWith(`${year}-`))),
      all: total,
    },
    averages: { d7: avg(7), d30: avg(30), d90: avg(90) },
    skills: doc.skills
      .map((s) => {
        const level = skillLevel(s.totalSkillXP);
        return { ...share(s.id, s.name, live.filter((r) => r.skillId === s.id)), level, tier: masteryTier(level).name, stars: prestigeStars(level) };
      })
      .sort((a, b) => b.xp - a.xp),
    tiers: TIERS.map((t) => share(t, labels.tier(t), live.filter((r) => r.effortTierSnapshot === t))),
    modes: MODES.map((m) => share(m, labels.mode(m), live.filter((r) => r.scheduleModeSnapshot === m))),
    time: {
      timerHoursAll: round1(f.timerSeconds / 3600),
      timerHours30: round1(since(30).filter((r) => r.timerUsed).reduce((n, r) => n + r.durationSecondsLogged, 0) / 3600),
      perSkill: doc.skills
        .map((s) => ({ label: s.name, value: round1(timed.filter((r) => r.skillId === s.id).reduce((n, r) => n + r.durationSecondsLogged, 0) / 3600) }))
        .filter((x) => x.value > 0)
        .sort((a, b) => b.value - a.value),
      perTier: TIERS.map((t) => {
        const rs = withTime.filter((r) => r.effortTierSnapshot === t);
        return { label: labels.tier(t), value: Math.round(ratio(rs.reduce((n, r) => n + r.durationSecondsLogged, 0), rs.length) / 60) };
      }),
    },
    speed: {
      bonuses: beat.length,
      attempts: speedTries.length,
      beatRate: ratio(beat.length, speedTries.length),
      bonusXP: beat.reduce((n, r) => n + r.timeXP, 0),
      savedHours: round1(f.speedSavedSeconds / 3600),
      avgSavedPct: ratio(savedPct.reduce((a, b) => a + b, 0), savedPct.length),
    },
    weekdays,
    dayparts,
    topTasks: topCounts(live),
    topBoosted: topCounts(live.filter((r) => r.wasBoosted)),
    streaks: {
      current: p.currentStreak + (list.at(-1)?.outcome === 'GOAL_MET' ? 1 : 0),
      longest: f.longestStreak,
      average: round1(ratio(lengths.reduce((a, b) => a + b, 0), lengths.length)),
      goalDays: f.goalMetDays,
      hitRate30: hitRate(30),
      hitRate90: hitRate(90),
      hitRateAll: hitRate(null),
    },
    economy: {
      freezesEarned: p.stats.streakFreezesEarned,
      freezesUsed: p.stats.streakFreezesUsed,
      vacationEarned: p.stats.vacationDaysEarned,
      vacationTaken: p.stats.vacationDaysTaken,
      overflowXP: p.stats.overflowXP,
      rerollsEarned: p.stats.rerollTokensEarned,
      rerollsSpent,
    },
    rust: {
      rustyNow: doc.skills.filter((s) => !s.isArchived && s.rustStatus === 'RUSTY').length,
      recoveries: p.stats.rustRecoveries,
      zeroRustNow: p.currentZeroRustStreak,
      zeroRustLongest: p.longestZeroRustStreak,
    },
    boss: {
      spawned,
      defeated: defeated.length,
      expired: expired.length,
      winRate: ratio(defeated.length, defeated.length + expired.length),
      streak: p.currentBossWinStreak,
      longestStreak: p.longestBossWinStreak,
      // The part of a Boss's XP above what the task would have paid unmultiplied.
      bonusXP: Math.round(bossRecords.reduce((n, r) => n + r.totalXPAwarded * (1 - 1 / BOSS_MULTIPLIER), 0)),
      avgHoursToDefeat: defeated.length
        ? round1(defeated.reduce((n, h) => n + (Date.parse(h.endedAtTimestamp) - Date.parse(h.spawnedAtTimestamp)) / 3_600_000, 0) / defeated.length)
        : null,
    },
    badges: {
      unlocked: unlocked(() => true),
      total: ACHIEVEMENTS.length,
      perCategory: CATEGORIES.map((c) => ({ key: c.key, name: c.name, unlocked: unlocked((a) => a.category === c.key), total: ACHIEVEMENTS.filter((a) => a.category === c.key).length })),
      perTier: RARITIES.map((tier) => ({ tier, unlocked: unlocked((a) => a.tier === tier), total: ACHIEVEMENTS.filter((a) => a.tier === tier).length })),
      hiddenFound: unlocked((a) => a.isHidden),
      hiddenTotal: ACHIEVEMENTS.filter((a) => a.isHidden).length,
    },
    records: {
      bestDay: bestDay ? { value: bestDay.xp, when: bestDay.date } : null,
      bestWeek: bestWeek ? { value: bestWeek[1], when: bestWeek[0] } : null,
      mostTasks: mostTasks ? { value: mostTasks.distinctTasks, when: mostTasks.date } : null,
      mostSkills: mostSkills ? { value: mostSkills.distinctSkills, when: mostSkills.date } : null,
      longestSession: session ? { value: Math.round(session.durationSecondsLogged / 60), when: session.localDate, task: session.taskTitleSnapshot } : null,
      bestSpeedBonus: speedTop ? { value: speedTop.timeXP, when: speedTop.localDate, task: speedTop.taskTitleSnapshot } : null,
      bestUnderPar: underPar
        ? {
            value: Math.round(ratio((underPar.targetMinutesSnapshot ?? 0) * 60 - underPar.durationSecondsLogged, (underPar.targetMinutesSnapshot ?? 0) * 60) * 100),
            when: underPar.localDate,
            task: underPar.taskTitleSnapshot,
          }
        : null,
      fastestBossHours: f.fastestBossHours !== null ? { value: round1(f.fastestBossHours), when: '' } : null,
    },
  };
}

/** Months the heatmap spans, for its labels: the column each month starts in. */
export function heatMonths(cells: HeatCell[]): { column: number; month: number }[] {
  const out: { column: number; month: number }[] = [];
  let last = -1;
  cells.forEach((c, i) => {
    const { month } = parts(c.date);
    if (i % 7 === 0 && month !== last) {
      out.push({ column: i / 7, month });
      last = month;
    }
  });
  return out;
}
