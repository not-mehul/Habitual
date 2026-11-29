// ============================================================
// The progression engine (build guide §3): completion XP, the profile
// level curve and its 25 Milestone Ranks, the skill level curve with its
// ten Mastery Tiers and Prestige Stars, and the titles they unlock.
// ============================================================

import type { EffortTier, TimeXPMode } from './types';

// ---------- completion XP (§3.1) ----------

export const BASE_XP: Record<EffortTier, number> = { EASY: 15, MEDIUM: 35, HARD: 70 };
export const DURATION_XP_PER_MINUTE = 2;
export const DURATION_CAP_MINUTES = 180;
export const MIN_TARGET_MINUTES = 2;
export const BOOST_MULTIPLIER = 1.75;
export const BOSS_MULTIPLIER = 2.5;
/** Back-to-back max-speed runs before suggesting a tighter par time. */
export const PAR_HINT_RUNS = 3;

export interface XPInput {
  effortTier: EffortTier;
  /** null when time XP is off for the task. */
  timeMode: TimeXPMode | null;
  /** Seconds logged, by the timer or from an estimate. */
  durationSeconds: number;
  /** A Speed Bonus needs the built-in timer; an estimate never earns one. */
  timerUsed: boolean;
  targetMinutes: number | null;
  boosted: boolean;
  boss: boolean;
}

export interface XPResult {
  baseXP: number;
  timeXP: number;
  multiplier: number;
  total: number;
  beatTargetTime: boolean;
  hitMaxSpeedCap: boolean;
  /** Timed, but under the minimum: "Finished too fast for a Speed Bonus". */
  tooFastForSpeedBonus: boolean;
  /** Seconds saved under par, for the analytics. */
  secondsUnderPar: number;
}

/** M_eff: whole minutes, rounded, between 0 and the 180-minute sanity cap. */
export function effectiveMinutes(seconds: number): number {
  return Math.min(Math.max(0, Math.round(seconds / 60)), DURATION_CAP_MINUTES);
}

export function durationXP(seconds: number): number {
  return effectiveMinutes(seconds) * DURATION_XP_PER_MINUTE;
}

/** Par time in seconds: never under two minutes. */
export function parSeconds(targetMinutes: number): number {
  return Math.max(MIN_TARGET_MINUTES * 60, Math.round(targetMinutes * 60));
}

/** T_min: the fewest timed seconds that can earn a Speed Bonus. */
export function minimumSpeedSeconds(targetMinutes: number): number {
  return Math.max(15, Math.round(0.1 * parSeconds(targetMinutes)));
}

export function maxSpeedBonus(effortTier: EffortTier): number {
  return Math.round(0.5 * BASE_XP[effortTier]);
}

/** r_speed: 0 at or over par, 1 once half the par time is saved. */
export function speedRatio(actualSeconds: number, targetMinutes: number): number {
  const target = parSeconds(targetMinutes);
  if (actualSeconds >= target) return 0;
  return Math.min(1, (target - actualSeconds) / (0.5 * target));
}

export function computeXP(input: XPInput): XPResult {
  const base = BASE_XP[input.effortTier];
  let timeXP = 0;
  let sub = base;
  let beat = false;
  let maxCap = false;
  let tooFast = false;
  let underPar = 0;

  if (input.timeMode === 'DURATION_ADDITIVE') {
    timeXP = durationXP(input.durationSeconds);
    sub = base + timeXP;
  } else if (input.timeMode === 'DURATION_ONLY') {
    timeXP = durationXP(input.durationSeconds);
    sub = Math.max(5, timeXP);
  } else if (input.timeMode === 'SPEED_BONUS') {
    if (input.timerUsed && input.targetMinutes != null) {
      const actual = Math.max(0, input.durationSeconds);
      const target = parSeconds(input.targetMinutes);
      if (actual < minimumSpeedSeconds(input.targetMinutes)) {
        tooFast = true;
      } else if (actual < target) {
        const r = speedRatio(actual, input.targetMinutes);
        timeXP = Math.round(maxSpeedBonus(input.effortTier) * r);
        beat = true;
        maxCap = r === 1;
        underPar = target - actual;
      }
    }
    sub = base + timeXP;
  }

  // Boss and Boost never stack: a Boss Project task can't hold a boost.
  const multiplier = input.boss ? BOSS_MULTIPLIER : input.boosted ? BOOST_MULTIPLIER : 1;
  return {
    baseXP: input.timeMode === 'DURATION_ONLY' ? 0 : base,
    timeXP,
    multiplier,
    total: Math.round(sub * multiplier),
    beatTargetTime: beat,
    hitMaxSpeedCap: maxCap,
    tooFastForSpeedBonus: tooFast,
    secondsUnderPar: underPar,
  };
}

// ---------- level curves (§3.2, §3.3) ----------

/** XP to go from profile level P to P + 1. */
export const profileStep = (level: number) => Math.round(120 + 22 * level ** 1.2);
/** XP to go from skill level L to L + 1. */
export const skillStep = (level: number) => Math.round(60 + 18 * level ** 1.25);

function curve(step: (level: number) => number) {
  // Cumulative XP at the start of each level, grown on demand: levels never stop.
  const starts = [0, 0]; // starts[1] = 0: level 1 begins at no XP
  const startOf = (level: number): number => {
    while (starts.length <= level) {
      const l = starts.length - 1;
      starts.push(starts[l]! + step(l));
    }
    return starts[level]!;
  };
  const levelFor = (xp: number): number => {
    let level = 1;
    while (startOf(level + 1) <= xp) level++;
    return level;
  };
  return { startOf, levelFor };
}

const profileCurve = curve(profileStep);
const skillCurve = curve(skillStep);

export interface LevelProgress {
  level: number;
  /** XP into the current level. */
  into: number;
  /** XP the current level takes in all. */
  span: number;
  /** XP still needed for the next level. */
  toNext: number;
  fraction: number;
}

function progressOn(c: ReturnType<typeof curve>, xp: number): LevelProgress {
  const total = Math.max(0, Math.floor(xp));
  const level = c.levelFor(total);
  const start = c.startOf(level);
  const span = c.startOf(level + 1) - start;
  const into = total - start;
  return { level, into, span, toNext: span - into, fraction: span ? into / span : 0 };
}

export const profileLevel = (xp: number) => profileCurve.levelFor(Math.max(0, xp));
export const profileProgress = (xp: number) => progressOn(profileCurve, xp);
export const profileXPForLevel = (level: number) => profileCurve.startOf(level);
export const skillLevel = (xp: number) => skillCurve.levelFor(Math.max(0, xp));
export const skillProgress = (xp: number) => progressOn(skillCurve, xp);
export const skillXPForLevel = (level: number) => skillCurve.startOf(level);

// ---------- Milestone Ranks (§3.2) ----------

export interface Rank {
  /** 1–25. */
  index: number;
  numeral: string;
  level: number;
  title: string;
  era: number;
  /** Weekly XP Boost allowance at this rank. */
  boosts: number;
  rerollTokens: number;
  /** Marks the ranks the guide names as Era Titles. */
  eraTitle?: boolean;
}

export const ERAS = ['Foundations', 'Momentum', 'Stewardship', 'Mastery', 'Legacy'] as const;

const R = (index: number, numeral: string, level: number, title: string, boosts: number, rerollTokens = 0, eraTitle = false): Rank => ({
  index,
  numeral,
  level,
  title,
  era: Math.ceil(index / 5),
  boosts,
  rerollTokens,
  ...(eraTitle ? { eraTitle } : {}),
});

export const RANKS: readonly Rank[] = [
  R(1, 'I', 1, 'Fresh Slate', 2),
  R(2, 'II', 3, 'Spark Igniter', 2),
  R(3, 'III', 6, 'Steady Hand', 2),
  R(4, 'IV', 10, 'Routine Builder', 3, 1),
  R(5, 'V', 15, 'Habit Apprentice', 3),
  R(6, 'VI', 20, 'Order Keeper', 3, 1),
  R(7, 'VII', 25, 'Daily Architect', 4),
  R(8, 'VIII', 32, 'Household Steward', 4),
  R(9, 'IX', 40, 'Rhythm Keeper', 4, 1),
  R(10, 'X', 50, 'Domain Warden', 5, 1),
  R(11, 'XI', 60, 'Sanctuary Builder', 5),
  R(12, 'XII', 70, 'Master of Upkeep', 5, 1),
  R(13, 'XIII', 85, 'System Sovereign', 6),
  R(14, 'XIV', 100, 'Centurion of Order', 6, 1, true),
  R(15, 'XV', 115, 'Grand Custodian', 6),
  R(16, 'XVI', 130, 'Life Engineer', 6, 1),
  R(17, 'XVII', 150, 'Paragon of Discipline', 7),
  R(18, 'XVIII', 165, 'Chronicle Keeper', 7),
  R(19, 'XIX', 180, 'Prime Sentinel', 7, 1),
  R(20, 'XX', 200, 'Apex Habitual', 7, 1, true),
  R(21, 'XXI', 210, 'Living Blueprint', 7),
  R(22, 'XXII', 220, 'Timeless Steward', 7),
  R(23, 'XXIII', 230, 'Sovereign of Self', 7, 1),
  R(24, 'XXIV', 240, 'Ascendant Architect', 7),
  R(25, 'XXV', 250, 'Eternal Habitual', 7, 1, true),
];

export const PARAGON_START = 250;
export const PARAGON_EVERY = 25;

export function rankForLevel(level: number): Rank {
  let rank = RANKS[0]!;
  for (const r of RANKS) if (level >= r.level) rank = r;
  return rank;
}

export function nextRank(level: number): Rank | null {
  return RANKS.find((r) => r.level > level) ?? null;
}

/** Paragon tiers past Level 250: one at 275, 300, 325, … */
export function paragonTier(level: number): number {
  return level >= PARAGON_START + PARAGON_EVERY ? Math.floor((level - PARAGON_START) / PARAGON_EVERY) : 0;
}

export function roman(n: number): string {
  const table: [number, string][] = [
    [1000, 'M'], [900, 'CM'], [500, 'D'], [400, 'CD'], [100, 'C'], [90, 'XC'],
    [50, 'L'], [40, 'XL'], [10, 'X'], [9, 'IX'], [5, 'V'], [4, 'IV'], [1, 'I'],
  ];
  let out = '';
  for (const [value, glyph] of table) {
    while (n >= value) {
      out += glyph;
      n -= value;
    }
  }
  return out;
}

/** "Eternal Habitual II" past Level 275; otherwise the rank's own title. */
export function rankName(level: number): string {
  const tier = paragonTier(level);
  const rank = rankForLevel(level);
  return tier ? `${rank.title} ${roman(tier)}` : rank.title;
}

export function boostAllowance(level: number): number {
  return rankForLevel(level).boosts;
}

// ---------- Mastery Tiers and Prestige Stars (§3.3) ----------

export interface MasteryTier {
  index: number;
  numeral: string;
  level: number;
  name: string;
  note: string;
}

export const MASTERY_TIERS: readonly MasteryTier[] = [
  { index: 1, numeral: 'I', level: 1, name: 'Initiate', note: 'Skill activated' },
  { index: 2, numeral: 'II', level: 5, name: 'Apprentice', note: 'Early consistency established' },
  { index: 3, numeral: 'III', level: 10, name: 'Practitioner', note: 'Reliable foundational habits' },
  { index: 4, numeral: 'IV', level: 15, name: 'Adept', note: 'Noticeable domain fluency' },
  { index: 5, numeral: 'V', level: 25, name: 'Specialist', note: 'Custom skill title eligibility' },
  { index: 6, numeral: 'VI', level: 40, name: 'Artisan', note: 'High-consistency craft' },
  { index: 7, numeral: 'VII', level: 55, name: 'Expert', note: 'Long-term reliability' },
  { index: 8, numeral: 'VIII', level: 70, name: 'Master', note: 'Veteran domain authority' },
  { index: 9, numeral: 'IX', level: 85, name: 'Grandmaster', note: 'Elite multi-year dedication' },
  { index: 10, numeral: 'X', level: 100, name: 'Virtuoso', note: 'Pinnacle mastery and Prestige' },
];

export function masteryTier(level: number): MasteryTier {
  let tier = MASTERY_TIERS[0]!;
  for (const t of MASTERY_TIERS) if (level >= t.level) tier = t;
  return tier;
}

export function nextMasteryTier(level: number): MasteryTier | null {
  return MASTERY_TIERS.find((t) => t.level > level) ?? null;
}

/** One star at Level 100, and another every 25 levels after. */
export function prestigeStars(level: number): number {
  return level >= 100 ? 1 + Math.floor((level - 100) / 25) : 0;
}

/** "Artisan of Kitchen & Culinary". */
export function masteryTitle(level: number, skillName: string): string {
  return `${masteryTier(level).name} of ${skillName}`;
}

// ---------- titles (§3.4) ----------

export interface TitleInfo {
  id: string;
  name: string;
  /** Where it comes from, shown in the title picker. */
  source: string;
}

export const rankTitleId = (rank: Rank) => `rank_${rank.index}`;

/** Every title that can be unlocked so far: the 25 rank titles. Achievement titles join in phase 4. */
export function titleInfo(id: string): TitleInfo | null {
  const m = /^rank_(\d+)$/.exec(id);
  if (m) {
    const rank = RANKS[Number(m[1]) - 1];
    if (rank) return { id, name: rank.title, source: `Rank ${rank.numeral} · Level ${rank.level}` };
  }
  return null;
}
