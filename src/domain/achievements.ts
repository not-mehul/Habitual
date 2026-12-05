// ============================================================
// The Achievement, Badge & Title Encyclopedia (build guide §10): 134
// accomplishments in 12 categories and 5 rarity tiers, 14 of them hidden
// until found. Each reads one number from domain/facts.ts against its
// target. Unlocks are permanent, and their rewards (Re-Roll Tokens,
// titles) are latched: given once, never again.
// ============================================================

import type { Facts } from './facts';

export type Rarity = 'BRONZE' | 'SILVER' | 'GOLD' | 'PLATINUM' | 'MYTHIC';

// `short` labels the cabinet's category chips; `name` is the full title.
export const CATEGORIES = [
  { key: 'streak', name: 'Consistency & Streak Legends', short: 'Streaks' },
  { key: 'volume', name: 'Lifetime Volume & Effort Mastery', short: 'Volume' },
  { key: 'boss', name: 'Boss Project Slayer & Conquest', short: 'Bosses' },
  { key: 'speed', name: 'Beat the Clock & Speed Mastery', short: 'Speed' },
  { key: 'timer', name: 'Deep Work & Endurance Timing', short: 'Deep work' },
  { key: 'skill', name: 'Skill Mastery, Breadth & Polymathy', short: 'Skills' },
  { key: 'rust', name: 'Rust Resistance & Phoenix Recoveries', short: 'Rust' },
  { key: 'schedule', name: 'Scheduling & Structure Architects', short: 'Scheduling' },
  { key: 'economy', name: 'Boost Tactician & Economy Mastery', short: 'Boosts' },
  { key: 'rhythm', name: 'Rhythm, Energy Resilience & Comebacks', short: 'Rhythm' },
  { key: 'calendar', name: 'Calendar & Life-Journey Anniversaries', short: 'Calendar' },
  { key: 'hidden', name: 'Hidden Feats', short: 'Hidden' },
] as const;
export type Category = (typeof CATEGORIES)[number]['key'];

export interface Achievement {
  id: string;
  category: Category;
  tier: Rarity;
  title: string;
  description: string;
  isHidden: boolean;
  target: number;
  /** The number counted towards the target. */
  measure: (f: Facts) => number;
  rewardReroll: boolean;
  /** The Title it unlocks, if any. */
  rewardTitle: string | null;
}

const T: Record<string, Rarity> = { B: 'BRONZE', S: 'SILVER', G: 'GOLD', P: 'PLATINUM', M: 'MYTHIC' };
const yes = (b: boolean) => (b ? 1 : 0);
const skillsAt = (level: number) => (f: Facts) => f.skillLevels.filter((l) => l >= level).length;
const maxLevel = (f: Facts) => Math.max(0, ...f.skillLevels);
const hours = (s: number) => Math.floor(s / 3600);

type Reward = '' | 'R' | `T:${string}` | `RT:${string}`;
type Row = [id: string, tier: keyof typeof T, title: string, description: string, target: number, measure: (f: Facts) => number, reward?: Reward];

function define(category: Category, rows: Row[], isHidden = false): Achievement[] {
  return rows.map(([id, tier, title, description, target, measure, reward = '']) => ({
    id,
    category,
    tier: T[tier]!,
    title,
    description,
    isHidden,
    target,
    measure,
    rewardReroll: reward === 'R' || reward.startsWith('RT:'),
    rewardTitle: reward.startsWith('T:') ? reward.slice(2) : reward.startsWith('RT:') ? reward.slice(3) : null,
  }));
}

const streak = (f: Facts) => f.longestStreak;
const done = (f: Facts) => f.completions;

export const ACHIEVEMENTS: readonly Achievement[] = [
  ...define('streak', [
    ['stk_1', 'B', 'Day One', 'Meet your Daily XP Goal for the first time.', 1, (f) => f.goalMetDays],
    ['stk_3', 'B', 'First Spark', 'Reach a 3-day streak.', 3, streak],
    ['stk_7', 'B', 'Week Warrior', 'Reach a 7-day streak.', 7, streak],
    ['stk_14', 'S', 'Fortnight Focus', 'Reach a 14-day streak.', 14, streak, 'T:the Consistent'],
    ['stk_30', 'S', 'Monthly Momentum', 'Reach a 30-day streak.', 30, streak, 'R'],
    ['stk_60', 'G', 'Two-Month Forge', 'Reach a 60-day streak.', 60, streak],
    ['stk_90', 'G', 'Quarter Keeper', 'Reach a 90-day streak.', 90, streak, 'RT:Keeper of the Flame'],
    ['stk_180', 'P', 'Half-Year Anchor', 'Reach a 180-day streak.', 180, streak, 'R'],
    ['stk_365', 'P', 'Solar Cycle', 'Reach a 365-day streak.', 365, streak, 'RT:the Unbroken'],
    ['stk_500', 'M', 'Five Hundred Strong', 'Reach a 500-day streak.', 500, streak, 'R'],
    ['stk_730', 'M', 'Two-Year Titan', 'Reach a 730-day streak.', 730, streak, 'RT:Force of Nature'],
    ['stk_1000', 'M', 'Millennial Flame', 'Reach a 1,000-day streak.', 1000, streak, 'RT:Immortal Rhythm'],
    ['days_100', 'S', 'Century of Effort', 'Meet your goal on 100 days in all.', 100, (f) => f.goalMetDays],
    ['days_500', 'G', 'Five Hundred Victories', 'Meet your goal on 500 days in all.', 500, (f) => f.goalMetDays, 'R'],
    ['days_1000', 'M', 'Thousand-Day Life', 'Meet your goal on 1,000 days in all.', 1000, (f) => f.goalMetDays, 'RT:the Relentless'],
  ]),
  ...define('volume', [
    ['vol_1', 'B', 'First Step', 'Complete your first chore.', 1, done],
    ['vol_25', 'B', 'Getting Traction', 'Complete 25 chores.', 25, done],
    ['vol_100', 'S', 'Centurion', 'Complete 100 chores.', 100, done],
    ['vol_500', 'S', 'Five Hundred Done', 'Complete 500 chores.', 500, done],
    ['vol_1000', 'G', 'One Thousand Strong', 'Complete 1,000 chores.', 1000, done, 'RT:Doer of Things'],
    ['vol_2500', 'G', 'Relentless Engine', 'Complete 2,500 chores.', 2500, done],
    ['vol_5000', 'P', 'Five Thousand Deeds', 'Complete 5,000 chores.', 5000, done, 'R'],
    ['vol_10000', 'M', 'Ten Thousand Mastery', 'Complete 10,000 chores.', 10000, done, 'RT:Living Engine'],
    ['vol_25000', 'M', 'Monument of Upkeep', 'Complete 25,000 chores.', 25000, done, 'R'],
    ['hard_10', 'B', 'Heavy Lifter', 'Complete 10 Hard tasks.', 10, (f) => f.hard],
    ['hard_50', 'S', 'Grit & Grind', 'Complete 50 Hard tasks.', 50, (f) => f.hard],
    ['hard_200', 'G', 'Mountain Mover', 'Complete 200 Hard tasks.', 200, (f) => f.hard, 'RT:Mountain Mover'],
    ['hard_500', 'P', 'Atlas', 'Complete 500 Hard tasks.', 500, (f) => f.hard, 'RT:Atlas'],
    ['xp_10k', 'B', 'Ten Thousand XP', 'Earn 10,000 Profile XP.', 10_000, (f) => f.profileXP],
    ['xp_100k', 'G', 'Six-Figure Upkeep', 'Earn 100,000 Profile XP.', 100_000, (f) => f.profileXP, 'R'],
    ['xp_1m', 'M', 'Millionaire of Order', 'Earn 1,000,000 Profile XP.', 1_000_000, (f) => f.profileXP, 'RT:Architect of Order'],
  ]),
  ...define('boss', [
    ['boss_1', 'B', 'Giant Killer', 'Defeat your first Boss Project.', 1, (f) => f.bossDefeats, 'RT:Giant Killer'],
    ['boss_3', 'S', 'Boss Hunter', 'Defeat 3 Boss Projects.', 3, (f) => f.bossDefeats, 'R'],
    ['boss_6', 'S', 'Dread Breaker', 'Defeat 6 Boss Projects.', 6, (f) => f.bossDefeats, 'R'],
    ['boss_12', 'G', 'Year of Conquest', 'Defeat 12 Boss Projects.', 12, (f) => f.bossDefeats, 'RT:Boss Hunter'],
    ['boss_25', 'P', 'Titan Slayer', 'Defeat 25 Boss Projects.', 25, (f) => f.bossDefeats, 'RT:Titan Breaker'],
    ['boss_50', 'M', 'Apex Conqueror', 'Defeat 50 Boss Projects.', 50, (f) => f.bossDefeats, 'RT:Dread Bane'],
    ['boss_100', 'M', 'Sovereign of Giants', 'Defeat 100 Boss Projects.', 100, (f) => f.bossDefeats, 'RT:Unstoppable Force'],
    ['boss_fast_24', 'S', 'Blitzkrieg', 'Defeat a Boss Project within 24 hours of its spawn.', 1, (f) => yes(f.fastestBossHours !== null && f.fastestBossHours <= 24)],
    ['boss_fast_6', 'G', 'Instant Execution', 'Defeat a Boss Project within 6 hours of its spawn.', 1, (f) => yes(f.fastestBossHours !== null && f.fastestBossHours <= 6), 'T:First Strike'],
    ['boss_stk_3', 'S', 'Unbroken Hunt', 'Defeat 3 Boss Projects in a row, none expiring.', 3, (f) => f.longestBossStreak],
    ['boss_stk_10', 'P', 'Flawless Campaign', 'Defeat 10 Boss Projects in a row, none expiring.', 10, (f) => f.longestBossStreak, 'R'],
    ['boss_sub_5', 'B', 'Piece by Piece', 'Defeat a Boss Project with 5 or more sub-tasks.', 1, (f) => yes(f.bossWithFiveSteps)],
    ['boss_no_reroll_5', 'G', 'Play the Hand Dealt', 'Defeat 5 Boss Projects in a row without a re-roll.', 5, (f) => f.bossNoRerollRun, 'R'],
  ]),
  ...define('speed', [
    ['spd_1', 'B', 'Under Par', 'Earn your first Speed Bonus.', 1, (f) => f.speedBonuses],
    ['spd_10', 'B', 'Brisk Pace', 'Earn 10 Speed Bonuses.', 10, (f) => f.speedBonuses],
    ['spd_50', 'S', 'Beat the Clock', 'Earn 50 Speed Bonuses.', 50, (f) => f.speedBonuses, 'T:Quickstep'],
    ['spd_100', 'G', 'Speed Demon', 'Earn 100 Speed Bonuses.', 100, (f) => f.speedBonuses, 'RT:Time Bender'],
    ['spd_300', 'P', 'Velocity Master', 'Earn 300 Speed Bonuses.', 300, (f) => f.speedBonuses, 'RT:Velocity Master'],
    ['spd_1000', 'M', 'Chronomancer', 'Earn 1,000 Speed Bonuses.', 1000, (f) => f.speedBonuses, 'RT:Chronomancer'],
    ['spd_max_10', 'S', 'Peak Efficiency', 'Hit the full Speed Bonus 10 times.', 10, (f) => f.maxSpeedRuns],
    ['spd_max_50', 'G', 'Razor Sharp', 'Hit the full Speed Bonus 50 times.', 50, (f) => f.maxSpeedRuns, 'R'],
    ['spd_boss', 'G', 'Speedrun the Giant', 'Defeat a Boss Project with a Speed Bonus on it.', 1, (f) => yes(f.speedBonusOnBoss), 'T:Boss Speedrunner'],
    ['spd_saved_10h', 'S', 'Reclaimed Hours', 'Save 10 hours under par in all.', 10, (f) => hours(f.speedSavedSeconds)],
    ['spd_saved_100h', 'P', 'Master of Time', 'Save 100 hours under par in all.', 100, (f) => hours(f.speedSavedSeconds), 'R'],
  ]),
  ...define('timer', [
    ['tmr_1h', 'B', 'First Hour', 'Log 1 hour on the timer.', 1, (f) => hours(f.timerSeconds)],
    ['tmr_10h', 'B', 'Clockwork', 'Log 10 hours on the timer.', 10, (f) => hours(f.timerSeconds)],
    ['tmr_50h', 'S', 'Fifty Hours of Focus', 'Log 50 hours on the timer.', 50, (f) => hours(f.timerSeconds), 'T:Clockwork'],
    ['tmr_100h', 'G', 'Century of Time', 'Log 100 hours on the timer.', 100, (f) => hours(f.timerSeconds), 'R'],
    ['tmr_250h', 'G', 'Quarter-Thousand Hours', 'Log 250 hours on the timer.', 250, (f) => hours(f.timerSeconds), 'T:Deep Focus'],
    ['tmr_500h', 'P', 'Five Hundred Hours', 'Log 500 hours on the timer.', 500, (f) => hours(f.timerSeconds), 'R'],
    ['tmr_1000h', 'M', 'Thousand-Hour Craft', 'Log 1,000 hours on the timer.', 1000, (f) => hours(f.timerSeconds), 'RT:Timekeeper'],
    ['tmr_2500h', 'M', 'Lifetime Devotion', 'Log 2,500 hours on the timer.', 2500, (f) => hours(f.timerSeconds), 'R'],
    ['tmr_ses_60', 'B', 'Power Hour', 'Complete one timed task of 60 minutes or more.', 60, (f) => Math.floor(f.longestSessionSeconds / 60)],
    ['tmr_ses_150', 'G', 'Marathon Session', 'Complete one timed task of 150 minutes or more.', 150, (f) => Math.floor(f.longestSessionSeconds / 60), 'T:Marathoner'],
  ]),
  ...define('skill', [
    ['skl_10', 'B', 'Practitioner', 'Reach Level 10 in any skill.', 10, maxLevel],
    ['skl_25', 'S', 'Specialist', 'Reach Level 25 in any skill.', 25, maxLevel, 'R'],
    ['skl_50', 'G', 'Veteran of Craft', 'Reach Level 50 in any skill.', 50, maxLevel, 'R'],
    ['skl_75', 'P', 'True Master', 'Reach Level 75 in any skill.', 75, maxLevel, 'R'],
    ['skl_100', 'M', 'Virtuoso', 'Reach Level 100 in any skill, its first Prestige Star.', 100, maxLevel, 'RT:Virtuoso'],
    ['skl_prestige_3', 'M', 'Three-Star Legend', 'Earn 3 Prestige Stars across your skills.', 3, (f) => f.prestigeStars, 'R'],
    ['poly_3_5', 'B', 'Balanced Start', 'Reach Level 5 in 3 skills.', 3, skillsAt(5)],
    ['poly_5_10', 'S', 'Jack of All Trades', 'Reach Level 10 in 5 skills.', 5, skillsAt(10), 'RT:Jack of All Trades'],
    ['poly_6_25', 'G', 'Renaissance Adult', 'Reach Level 25 in 6 skills.', 6, skillsAt(25), 'RT:Polymath'],
    ['poly_8_40', 'P', 'Full-Spectrum Steward', 'Reach Level 40 in 8 skills.', 8, skillsAt(40), 'R'],
    ['poly_10_50', 'M', 'Master of All Domains', 'Reach Level 50 in 10 skills.', 10, skillsAt(50), 'RT:Grand Polymath'],
    ['skl_custom', 'B', 'Self-Authored', 'Make a skill of your own and reach Level 5 in it.', 1, (f) => yes(f.customSkillAt5)],
    ['skl_day_5', 'S', 'Cross-Trained', 'Complete tasks in 5 skills on one day.', 5, (f) => f.mostSkillsInADay],
  ]),
  ...define('rust', [
    ['rst_rec_1', 'B', 'Wipe the Slate', 'Recover a Rusty skill.', 1, (f) => f.rustRecoveries],
    ['rst_rec_5', 'B', 'Polish & Shine', 'Recover a Rusty skill 5 times.', 5, (f) => f.rustRecoveries],
    ['rst_rec_15', 'S', 'Rust Buster', 'Recover a Rusty skill 15 times.', 15, (f) => f.rustRecoveries, 'RT:Rustbane'],
    ['rst_rec_50', 'G', 'Phoenix of Order', 'Recover a Rusty skill 50 times.', 50, (f) => f.rustRecoveries, 'RT:Phoenix of Order'],
    ['rst_zero_14', 'B', 'Clean Slate', 'Keep every skill free of rust for 14 days running.', 14, (f) => f.longestZeroRust],
    ['rst_zero_30', 'S', 'Zero-Rust Month', 'Keep every skill free of rust for 30 days running.', 30, (f) => f.longestZeroRust, 'T:the Polished'],
    ['rst_zero_90', 'G', 'Stainless Quarter', 'Keep every skill free of rust for 90 days running.', 90, (f) => f.longestZeroRust, 'R'],
    ['rst_zero_180', 'P', 'Mirror Finish', 'Keep every skill free of rust for 180 days running.', 180, (f) => f.longestZeroRust, 'R'],
    ['rst_zero_365', 'M', 'Stainless Year', 'Keep every skill free of rust for 365 days running.', 365, (f) => f.longestZeroRust, 'RT:Stainless'],
    ['rst_save_3', 'G', 'Triple Rescue', 'Recover 3 Rusty skills on one day.', 3, (f) => f.mostRecoveredInADay],
  ]),
  ...define('schedule', [
    ['sch_fix_100', 'S', 'Like Clockwork', 'Complete 100 calendar tasks.', 100, (f) => f.fixed],
    ['sch_fix_500', 'G', 'Calendar Master', 'Complete 500 calendar tasks.', 500, (f) => f.fixed],
    ['sch_rol_100', 'S', 'Rolling Stone', 'Complete 100 rolling tasks.', 100, (f) => f.rolling],
    ['sch_rol_500', 'G', 'Rhythm of Maintenance', 'Complete 500 rolling tasks.', 500, (f) => f.rolling],
    ['sch_any_250', 'S', 'Micro-Habit Hero', 'Complete 250 any-time tasks.', 250, (f) => f.anytime],
    ['sch_one_25', 'B', 'Project Finisher', 'Complete 25 one-off tasks.', 25, (f) => f.oneOff],
    ['sch_one_100', 'G', 'Closure Specialist', 'Complete 100 one-off tasks.', 100, (f) => f.oneOff, 'T:Closer'],
    ['sub_100', 'S', 'Checklist Crusher', 'Check off 100 sub-tasks on completed tasks.', 100, (f) => f.subTasksChecked],
    ['sub_1000', 'P', 'Granular Genius', 'Check off 1,000 sub-tasks on completed tasks.', 1000, (f) => f.subTasksChecked, 'R'],
    ['qp_50', 'S', 'Fate Decides', 'Complete 50 tasks chosen by Quick Pick.', 50, (f) => f.quickPicked, 'T:Zero-Friction'],
  ]),
  ...define('economy', [
    ['bst_10', 'B', 'First Surge', 'Complete 10 boosted tasks.', 10, (f) => f.boosted],
    ['bst_50', 'S', 'Power Surge', 'Complete 50 boosted tasks.', 50, (f) => f.boosted],
    ['bst_150', 'G', 'High Voltage', 'Complete 150 boosted tasks.', 150, (f) => f.boosted, 'RT:Overcharged'],
    ['bst_500', 'P', 'Perpetual Overdrive', 'Complete 500 boosted tasks.', 500, (f) => f.boosted, 'R'],
    ['bst_hard_25', 'S', 'Tactical Strike', 'Complete 25 boosted Hard tasks.', 25, (f) => f.boostedHard],
    ['eco_frz_max', 'B', 'Ice Vault', 'Hold the most Streak Freezes: 3.', 3, (f) => f.freezesHeld],
    ['eco_vac_max', 'G', 'Sabbatical Ready', 'Hold the most Vacation Days: 15.', 15, (f) => f.vacationDaysHeld, 'T:Well-Earned Rest'],
    ['eco_vac_use', 'B', 'Guilt-Free Rest', 'Come back from a vacation with your streak intact.', 1, (f) => f.vacationsKept],
    ['eco_ovf_10', 'G', 'Cup Runneth Over', 'Turn a token over its cap into XP 10 times.', 10, (f) => f.overflowCount],
  ]),
  ...define('rhythm', [
    ['rhy_dawn_25', 'B', 'Early Bird', 'Complete 25 tasks between 5 and 8 in the morning.', 25, (f) => f.dawn],
    ['rhy_dawn_150', 'G', 'Dawnbreaker', 'Complete 150 tasks between 5 and 8 in the morning.', 150, (f) => f.dawn, 'T:Dawnbreaker'],
    ['rhy_night_25', 'B', 'Midnight Oil', 'Complete 25 tasks between 10 at night and 2 in the morning.', 25, (f) => f.night],
    ['rhy_night_150', 'G', 'Night Watch', 'Complete 150 tasks between 10 at night and 2 in the morning.', 150, (f) => f.night, 'T:Night Watch'],
    ['rhy_wknd_20', 'S', 'Weekend Warrior', 'Meet your goal on both days of 20 weekends.', 20, (f) => f.weekendsMet, 'T:Weekend Titan'],
    ['rhy_low_1', 'B', 'Low-Battery Win', 'Meet your goal with Easy tasks only.', 1, (f) => f.lowEnergyDays],
    ['rhy_low_25', 'G', 'Low-Energy Legend', 'Meet your goal with Easy tasks only on 25 days.', 25, (f) => f.lowEnergyDays, 'T:Low-Energy Legend'],
    ['rhy_comeback', 'S', 'Comeback Kid', 'Build a 14-day streak again after losing one of 14 days or more.', 1, (f) => yes(f.comeback), 'T:the Resilient'],
    ['rhy_overdrive_10', 'G', 'Double Down', 'Earn twice your goal on 10 days.', 10, (f) => f.overdriveDays],
  ]),
  ...define('calendar', [
    ['cal_newyear', 'S', 'Day One of the Year', 'Meet your goal on the first of January.', 1, (f) => yes(f.newYear)],
    ['cal_perfect_wk', 'B', 'Perfect Week', 'Meet your goal Monday to Sunday, no freezes.', 1, (f) => yes(f.perfectWeek)],
    ['cal_perfect_mo', 'G', 'Perfect Month', 'Meet your goal every day of a calendar month, no freezes or vacation.', 1, (f) => yes(f.perfectMonth), 'R'],
    ['cal_4seasons', 'G', 'Four Seasons', 'Meet your goal on 20 days in each of winter, spring, summer and autumn.', 20, (f) => f.seasonsMin, 'T:All-Season Steward'],
    ['cal_anniv_1', 'P', 'One Year Habitual', 'Complete a task a year after your first.', 365, (f) => f.daysActive, 'RT:Year-One Veteran'],
    ['cal_anniv_2', 'P', 'Two Years Habitual', 'Complete a task two years after your first.', 730, (f) => f.daysActive, 'R'],
    ['cal_anniv_3', 'M', 'Three Years Habitual', 'Complete a task three years after your first.', 1095, (f) => f.daysActive, 'RT:Architect of Calm'],
    ['cal_backup_1', 'B', 'Safe & Sound', 'Export your first backup.', 1, (f) => f.backupsExported],
  ]),
  ...define(
    'hidden',
    [
      ['sec_bullseye', 'S', 'Bullseye', 'End a day on exactly your goal, not one XP over.', 1, (f) => yes(f.bullseye), 'T:Precision'],
      ['sec_buzzer', 'S', 'Buzzer Beater', 'Meet your goal between 11:45 and 11:59 at night.', 1, (f) => yes(f.buzzerBeater)],
      ['sec_boss_buzzer', 'G', 'At the Eleventh Hour', 'Defeat a Boss Project with under an hour left.', 1, (f) => yes(f.clutchBossMinutes !== null && f.clutchBossMinutes < 60), 'T:Clutch'],
      ['sec_ten_day', 'S', 'Ten-Task Tornado', 'Complete 10 different tasks in one day.', 10, (f) => f.mostTasksInADay],
      ['sec_twenty_day', 'P', 'Whirlwind', 'Complete 20 different tasks in one day.', 20, (f) => f.mostTasksInADay, 'R'],
      ['sec_4x_xp', 'G', 'Supernova Day', 'Earn four times your goal in one day.', 1, (f) => yes(f.supernova)],
      ['sec_quad_mode', 'S', 'All Four Winds', 'Complete a calendar, a rolling, an any-time and a one-off task on one day.', 1, (f) => yes(f.allFourModes)],
      ['sec_par_tighten', 'S', 'Raising the Bar', 'Tighten a par after three full-speed runs, then beat it.', 1, (f) => f.parTightenWins],
      ['sec_vac_worker', 'B', 'Can’t Stop, Won’t Stop', 'Complete 3 chores while on vacation.', 3, (f) => f.vacationChores],
      ['sec_all_boost', 'S', 'Full Battery Drain', 'Spend every weekly boost before Wednesday ends.', 1, (f) => yes(f.allBoostsByWednesday)],
      ['sec_sub_10', 'S', 'Master Checklist', 'Complete a task with 10 or more sub-tasks checked.', 10, (f) => f.biggestChecklist],
      ['sec_leap', 'P', 'Leap of Order', 'Meet your goal on the 29th of February.', 1, (f) => yes(f.leapDay), 'T:Time Traveler'],
      ['sec_3am', 'B', 'Witching Hour Upkeep', 'Complete a chore between 3 and 4 in the morning.', 1, (f) => yes(f.threeAm)],
      ['sec_full_sweep', 'P', 'Total Domain Sweep', 'Complete a task in every one of six or more skills on one day.', 1, (f) => yes(f.fullSweep), 'RT:Omni-Keeper'],
    ],
    true,
  ),
];

export const achievementTitleId = (a: Achievement) => `ach_${a.id}`;

export function achievement(id: string): Achievement | undefined {
  return ACHIEVEMENTS.find((a) => a.id === id);
}

/** The achievement behind an `ach_…` title id. */
export function achievementForTitle(titleId: string): Achievement | undefined {
  const m = /^ach_(.+)$/.exec(titleId);
  return m ? achievement(m[1]!) : undefined;
}

export const progressOf = (a: Achievement, f: Facts) => Math.min(a.target, Math.max(0, Math.floor(a.measure(f))));
