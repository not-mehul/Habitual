// ============================================================
// Everything the achievements (§10) and the analytics (§11) count,
// worked out in one pass from the completion ledger, the daily
// summaries, the Boss history and the profile. Undone completions never
// count. Today is included as it stands, so a feat earned today shows
// today.
// ============================================================

import { addDays, daysBetween, isoWeek, todayOf, parts, weekday, type LocalDate } from './dates';
import { prestigeStars, skillLevel } from './progression';
import type { CompletionRecord, DayOutcome, HabitualDoc } from './types';

/** One day of activity: a settled day, or today so far. */
export interface Day {
  date: LocalDate;
  xp: number;
  goal: number;
  /** Settled days have an outcome; today has 'GOAL_MET' once met, else null. */
  outcome: DayOutcome | null;
  isToday: boolean;
  completions: number;
  distinctTasks: number;
  distinctSkills: number;
  minutes: number;
  /** Every completion that day was Easy. */
  onlyEasy: boolean;
  /** Schedule modes used that day. */
  modes: number;
  /** Distinct skills whose rust a completion cleared. */
  recovered: number;
}

export interface Facts {
  completions: number;
  hard: number;
  fixed: number;
  rolling: number;
  anytime: number;
  oneOff: number;
  subTasksChecked: number;
  quickPicked: number;
  boosted: number;
  boostedHard: number;
  speedBonuses: number;
  maxSpeedRuns: number;
  speedSavedSeconds: number;
  speedBonusOnBoss: boolean;
  timerSeconds: number;
  longestSessionSeconds: number;
  biggestChecklist: number;
  dawn: number;
  night: number;
  threeAm: boolean;
  profileXP: number;
  skillLevels: number[];
  prestigeStars: number;
  customSkillAt5: boolean;
  longestStreak: number;
  goalMetDays: number;
  bossDefeats: number;
  fastestBossHours: number | null;
  /** The fewest minutes left on a Boss when it was beaten. */
  clutchBossMinutes: number | null;
  longestBossStreak: number;
  bossWithFiveSteps: boolean;
  bossNoRerollRun: number;
  rustRecoveries: number;
  longestZeroRust: number;
  mostRecoveredInADay: number;
  freezesHeld: number;
  vacationDaysHeld: number;
  vacationsKept: number;
  overflowCount: number;
  weekendsMet: number;
  lowEnergyDays: number;
  comeback: boolean;
  overdriveDays: number;
  supernova: boolean;
  bullseye: boolean;
  buzzerBeater: boolean;
  mostTasksInADay: number;
  mostSkillsInADay: number;
  allFourModes: boolean;
  vacationChores: number;
  allBoostsByWednesday: boolean;
  leapDay: boolean;
  fullSweep: boolean;
  newYear: boolean;
  perfectWeek: boolean;
  perfectMonth: boolean;
  /** The fewest goal-met days in any one of the four seasons. */
  seasonsMin: number;
  /** Days from the first activity to the latest completion. */
  daysActive: number;
  parTightenWins: number;
  backupsExported: number;
}

const isMet = (d: Day) => d.outcome === 'GOAL_MET';
const localHour = (r: CompletionRecord) => new Date(r.completedAtTimestamp).getHours();
const localMinute = (r: CompletionRecord) => new Date(r.completedAtTimestamp).getMinutes();
const SEASON: Record<number, number> = { 12: 0, 1: 0, 2: 0, 3: 1, 4: 1, 5: 1, 6: 2, 7: 2, 8: 2, 9: 3, 10: 3, 11: 3 };

/** Live completions grouped by local date. */
export function byDate(doc: HabitualDoc): Map<LocalDate, CompletionRecord[]> {
  const map = new Map<LocalDate, CompletionRecord[]>();
  for (const r of doc.completions) {
    if (r.isUndone) continue;
    const list = map.get(r.localDate);
    if (list) list.push(r);
    else map.set(r.localDate, [r]);
  }
  return map;
}

function dayOf(date: LocalDate, records: CompletionRecord[], goal: number, outcome: DayOutcome | null, isToday: boolean): Day {
  return {
    date,
    xp: records.reduce((sum, r) => sum + r.totalXPAwarded, 0),
    goal,
    outcome,
    isToday,
    completions: records.length,
    distinctTasks: new Set(records.map((r) => r.taskId)).size,
    distinctSkills: new Set(records.map((r) => r.skillId)).size,
    minutes: Math.round(records.reduce((sum, r) => sum + r.durationSecondsLogged, 0) / 60),
    onlyEasy: records.length > 0 && records.every((r) => r.effortTierSnapshot === 'EASY'),
    modes: new Set(records.map((r) => r.scheduleModeSnapshot)).size,
    recovered: new Set(records.filter((r) => r.clearedSkillRust).map((r) => r.skillId)).size,
  };
}

/** Every settled day in order, then today. */
export function days(doc: HabitualDoc, now: Date, grouped = byDate(doc)): Day[] {
  const today = todayOf(doc, now);
  const out = doc.dailySummaries.filter((s) => s.date < today).map((s) => dayOf(s.date, grouped.get(s.date) ?? [], s.dailyGoalTarget, s.dayOutcome, false));
  const todays = grouped.get(today) ?? [];
  const goal = doc.profile.activeDailyXPGoal;
  const xp = todays.reduce((sum, r) => sum + r.totalXPAwarded, 0);
  out.push(dayOf(today, todays, goal, xp >= goal ? 'GOAL_MET' : null, true));
  return out;
}

/** The streak as it ran through the days: each day's length, and the lengths that ended. */
function streakRuns(list: Day[]): { longest: number; broken: number[]; comeback: boolean } {
  let run = 0;
  let longest = 0;
  const broken: number[] = [];
  let comeback = false;
  for (const d of list) {
    if (d.outcome === 'GOAL_MET') run++;
    else if (d.outcome === 'MISSED') {
      if (run > 0) broken.push(run);
      run = 0;
    } else if (d.outcome === null && !d.isToday) run = 0;
    longest = Math.max(longest, run);
    if (run >= 14 && broken.some((b) => b >= 14)) comeback = true;
  }
  return { longest, broken, comeback };
}

export function facts(doc: HabitualDoc, now: Date): Facts {
  const live = doc.completions.filter((r) => !r.isUndone);
  const grouped = byDate(doc);
  const list = days(doc, now, grouped);
  const p = doc.profile;
  const today = todayOf(doc, now);

  const count = (pred: (r: CompletionRecord) => boolean) => live.reduce((n, r) => n + (pred(r) ? 1 : 0), 0);
  const timed = live.filter((r) => r.timerUsed);
  const beat = live.filter((r) => r.beatTargetTime);

  const levels = doc.skills.map((s) => skillLevel(s.totalSkillXP));
  const defeats = doc.bossProjectHistory.filter((h) => h.outcome === 'DEFEATED' && !h.isUndone);
  const ended = doc.bossProjectHistory.filter((h) => !h.isUndone);
  let noRerollRun = 0;
  let bestNoReroll = 0;
  for (const h of ended) {
    noRerollRun = h.outcome === 'DEFEATED' && h.rerollsUsed === 0 ? noRerollRun + 1 : 0;
    bestNoReroll = Math.max(bestNoReroll, noRerollRun);
  }
  const bossRecords = new Map(live.filter((r) => r.wasBossProject).map((r) => [r.id, r]));

  // Weekends with both days met, and perfect weeks and months.
  const met = new Set(list.filter(isMet).map((d) => d.date));
  const frozenOrAway = new Set(list.filter((d) => d.outcome === 'STREAK_FROZEN' || d.outcome === 'VACATION').map((d) => d.date));
  let weekendsMet = 0;
  let perfectWeek = false;
  let perfectMonth = false;
  for (const date of met) {
    const dow = weekday(date);
    if (dow === 6 && met.has(addDays(date, 1))) weekendsMet++;
    if (dow === 1 && [1, 2, 3, 4, 5, 6].every((i) => met.has(addDays(date, i)))) perfectWeek = true;
    const { year, month, day } = parts(date);
    if (day === 1) {
      const length = new Date(year, month, 0).getDate();
      let all = true;
      for (let i = 0; i < length && all; i++) {
        const d = addDays(date, i);
        all = met.has(d) && !frozenOrAway.has(d) && d <= today;
      }
      // Today only completes a month once it is the month's last day and met.
      if (all) perfectMonth = true;
    }
  }
  const seasons = [0, 0, 0, 0];
  for (const date of met) seasons[SEASON[parts(date).month]!]!++;

  // Buzzer beater: the completion that met the goal came between 23:45 and 23:59.
  let buzzer = false;
  for (const d of list) {
    if (!isMet(d)) continue;
    let sum = 0;
    for (const r of [...(grouped.get(d.date) ?? [])].sort((a, b) => a.completedAtTimestamp.localeCompare(b.completedAtTimestamp))) {
      const before = sum;
      sum += r.totalXPAwarded;
      if (before < d.goal && sum >= d.goal) {
        if (localHour(r) === 23 && localMinute(r) >= 45) buzzer = true;
        break;
      }
    }
  }

  const vacationDates = new Set(list.filter((d) => d.outcome === 'VACATION').map((d) => d.date));
  const v = p.vacation;
  if (v.isActive && v.startDate && v.endDate && v.startDate <= today && today <= v.endDate) vacationDates.add(today);

  const activeSkills = doc.skills.filter((s) => !s.isArchived);
  const todayDay = list.at(-1)!;
  const allowance = p.weeklyBoosts.remaining + live.filter((r) => r.wasBoosted && isoWeek(r.localDate) === isoWeek(today)).length + doc.tasks.filter((t) => t.isBoostedThisWeek).length;
  const dowToday = weekday(today);

  const runs = streakRuns(list);
  return {
    completions: live.length,
    hard: count((r) => r.effortTierSnapshot === 'HARD'),
    fixed: count((r) => r.scheduleModeSnapshot === 'FIXED'),
    rolling: count((r) => r.scheduleModeSnapshot === 'ROLLING'),
    anytime: count((r) => r.scheduleModeSnapshot === 'REPEATABLE_ANYTIME'),
    oneOff: count((r) => r.scheduleModeSnapshot === 'ONE_OFF'),
    subTasksChecked: live.reduce((n, r) => n + r.subTaskCountSnapshot, 0),
    quickPicked: count((r) => r.wasQuickPicked),
    boosted: count((r) => r.wasBoosted),
    boostedHard: count((r) => r.wasBoosted && r.effortTierSnapshot === 'HARD'),
    speedBonuses: beat.length,
    maxSpeedRuns: count((r) => r.hitMaxSpeedCap),
    speedSavedSeconds: beat.reduce((n, r) => n + Math.max(0, (r.targetMinutesSnapshot ?? 0) * 60 - r.durationSecondsLogged), 0),
    speedBonusOnBoss: beat.some((r) => r.wasBossProject),
    timerSeconds: timed.reduce((n, r) => n + r.durationSecondsLogged, 0),
    longestSessionSeconds: timed.reduce((n, r) => Math.max(n, r.durationSecondsLogged), 0),
    biggestChecklist: live.reduce((n, r) => Math.max(n, r.subTaskCountSnapshot), 0),
    dawn: count((r) => localHour(r) >= 5 && localHour(r) < 8),
    night: count((r) => localHour(r) >= 22 || localHour(r) < 2),
    threeAm: live.some((r) => localHour(r) === 3),
    profileXP: p.totalProfileXP,
    skillLevels: levels,
    prestigeStars: levels.reduce((n, l) => n + prestigeStars(l), 0),
    customSkillAt5: doc.skills.some((s) => s.templateKey === null && skillLevel(s.totalSkillXP) >= 5),
    longestStreak: Math.max(p.longestStreak, p.currentStreak + (isMet(todayDay) ? 1 : 0), runs.longest),
    goalMetDays: p.totalGoalMetDays + (isMet(todayDay) ? 1 : 0),
    bossDefeats: defeats.length,
    fastestBossHours: defeats.length ? Math.min(...defeats.map((h) => (Date.parse(h.endedAtTimestamp) - Date.parse(h.spawnedAtTimestamp)) / 3_600_000)) : null,
    clutchBossMinutes: defeats.length ? Math.min(...defeats.map((h) => (Date.parse(h.expiresAtTimestamp) - Date.parse(h.endedAtTimestamp)) / 60_000)) : null,
    longestBossStreak: p.longestBossWinStreak,
    bossWithFiveSteps: defeats.some((h) => (h.recordId ? (bossRecords.get(h.recordId)?.subTaskTotalSnapshot ?? 0) : 0) >= 5),
    bossNoRerollRun: bestNoReroll,
    rustRecoveries: p.stats.rustRecoveries,
    longestZeroRust: p.longestZeroRustStreak,
    mostRecoveredInADay: list.reduce((n, d) => Math.max(n, d.recovered), 0),
    freezesHeld: p.tokens.streakFreezes,
    vacationDaysHeld: p.tokens.vacationDays,
    vacationsKept: p.stats.vacationsKept,
    overflowCount: p.stats.overflowCount,
    weekendsMet,
    lowEnergyDays: list.filter((d) => isMet(d) && d.onlyEasy).length,
    comeback: runs.comeback,
    overdriveDays: list.filter((d) => d.xp >= 2 * d.goal && d.completions > 0).length,
    supernova: list.some((d) => d.xp >= 4 * d.goal && d.completions > 0),
    // Exactly on the goal, on a day that is over.
    bullseye: list.some((d) => !d.isToday && d.completions > 0 && d.xp === d.goal),
    buzzerBeater: buzzer,
    mostTasksInADay: list.reduce((n, d) => Math.max(n, d.distinctTasks), 0),
    mostSkillsInADay: list.reduce((n, d) => Math.max(n, d.distinctSkills), 0),
    allFourModes: list.some((d) => d.modes === 4),
    vacationChores: live.filter((r) => vacationDates.has(r.localDate)).length,
    // Mon–Wed with every boost of the week spent on a completion.
    allBoostsByWednesday:
      dowToday >= 1 && dowToday <= 3 && allowance >= 2 && p.weeklyBoosts.remaining === 0 && !doc.tasks.some((t) => t.isBoostedThisWeek),
    leapDay: [...met].some((d) => d.endsWith('-02-29')),
    // Every active skill (six or more) touched today.
    fullSweep: activeSkills.length >= 6 && activeSkills.every((s) => (grouped.get(today) ?? []).some((r) => r.skillId === s.id)),
    newYear: [...met].some((d) => d.endsWith('-01-01')),
    perfectWeek,
    perfectMonth,
    seasonsMin: Math.min(...seasons),
    daysActive: p.firstActivityDate && live.length ? Math.max(...live.map((r) => daysBetween(p.firstActivityDate!, r.localDate))) : 0,
    parTightenWins: p.stats.parTightenWins,
    backupsExported: p.stats.backupsExported,
  };
}
