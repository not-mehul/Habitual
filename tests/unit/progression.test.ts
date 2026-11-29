import { describe, expect, it } from 'vitest';
import {
  computeXP,
  masteryTier,
  minimumSpeedSeconds,
  paragonTier,
  prestigeStars,
  profileLevel,
  profileProgress,
  profileStep,
  profileXPForLevel,
  rankForLevel,
  rankName,
  RANKS,
  skillLevel,
  skillStep,
  skillXPForLevel,
  type XPInput,
} from '../../src/domain/progression';

const base: XPInput = { effortTier: 'EASY', timeMode: null, durationSeconds: 0, timerUsed: false, targetMinutes: null, boosted: false, boss: false };
const xp = (patch: Partial<XPInput>) => computeXP({ ...base, ...patch });

describe('completion XP (§3.1)', () => {
  it('pays the base tier XP', () => {
    expect(xp({}).total).toBe(15);
    expect(xp({ effortTier: 'MEDIUM' }).total).toBe(35);
    expect(xp({ effortTier: 'HARD' }).total).toBe(70);
  });

  it('adds 2 XP a minute for duration, capped at 180 minutes', () => {
    expect(xp({ timeMode: 'DURATION_ADDITIVE', durationSeconds: 25 * 60 }).total).toBe(15 + 50);
    expect(xp({ timeMode: 'DURATION_ADDITIVE', durationSeconds: 10 * 3600 }).total).toBe(15 + 360);
    expect(xp({ timeMode: 'DURATION_ADDITIVE', durationSeconds: 89 }).timeXP).toBe(2); // rounds to 1 minute
  });

  it('gives duration-only tasks at least 5 XP', () => {
    expect(xp({ timeMode: 'DURATION_ONLY', durationSeconds: 0 }).total).toBe(5);
    expect(xp({ timeMode: 'DURATION_ONLY', durationSeconds: 10 * 60 }).total).toBe(20);
  });

  it('scales the speed bonus up to half the base XP at 50% time saved', () => {
    const hard = { effortTier: 'HARD' as const, timeMode: 'SPEED_BONUS' as const, timerUsed: true, targetMinutes: 20 };
    expect(xp({ ...hard, durationSeconds: 10 * 60 })).toMatchObject({ timeXP: 35, total: 105, hitMaxSpeedCap: true, beatTargetTime: true });
    expect(xp({ ...hard, durationSeconds: 5 * 60 }).timeXP).toBe(35);
    expect(xp({ ...hard, durationSeconds: 15 * 60 })).toMatchObject({ timeXP: 18, hitMaxSpeedCap: false, beatTargetTime: true });
    // Overtime costs nothing.
    expect(xp({ ...hard, durationSeconds: 40 * 60 })).toMatchObject({ timeXP: 0, total: 70, beatTargetTime: false });
  });

  it('needs the timer for a speed bonus', () => {
    expect(xp({ timeMode: 'SPEED_BONUS', targetMinutes: 10, durationSeconds: 60, timerUsed: false }).total).toBe(15);
  });

  it('gives no speed bonus under the minimum timer guardrail', () => {
    expect(minimumSpeedSeconds(10)).toBe(60);
    expect(minimumSpeedSeconds(2)).toBe(15);
    expect(xp({ timeMode: 'SPEED_BONUS', targetMinutes: 10, durationSeconds: 59, timerUsed: true })).toMatchObject({ timeXP: 0, tooFastForSpeedBonus: true, beatTargetTime: false });
    expect(xp({ timeMode: 'SPEED_BONUS', targetMinutes: 10, durationSeconds: 60, timerUsed: true }).timeXP).toBe(8);
  });

  it('applies the boost and boss multipliers, never both', () => {
    expect(xp({ effortTier: 'MEDIUM', boosted: true }).total).toBe(61); // 35 × 1.75 = 61.25
    expect(xp({ effortTier: 'HARD', boss: true }).total).toBe(175);
    expect(xp({ effortTier: 'HARD', boss: true, boosted: true }).multiplier).toBe(2.5);
  });
});

describe('profile levels and ranks (§3.2)', () => {
  it('follows the curve', () => {
    expect(profileStep(1)).toBe(142);
    expect(profileLevel(0)).toBe(1);
    expect(profileLevel(141)).toBe(1);
    expect(profileLevel(142)).toBe(2);
    expect(profileXPForLevel(10)).toBe(2493);
    expect(profileXPForLevel(250)).toBe(1907262);
    expect(profileProgress(200)).toMatchObject({ level: 2, into: 58 });
  });

  it('keeps going past 250, into Paragon tiers', () => {
    expect(profileLevel(profileXPForLevel(300))).toBe(300);
    expect(paragonTier(274)).toBe(0);
    expect(paragonTier(275)).toBe(1);
    expect(paragonTier(300)).toBe(2);
    expect(rankName(300)).toBe('Eternal Habitual II');
  });

  it('has 25 ranks, with boosts growing from 2 to 7', () => {
    expect(RANKS).toHaveLength(25);
    expect(rankForLevel(1).title).toBe('Fresh Slate');
    expect(rankForLevel(9).title).toBe('Steady Hand');
    expect(rankForLevel(10)).toMatchObject({ title: 'Routine Builder', boosts: 3, rerollTokens: 1 });
    expect(rankForLevel(150).boosts).toBe(7);
    expect(RANKS.map((r) => r.boosts)).toEqual([...RANKS.map((r) => r.boosts)].sort((a, b) => a - b));
  });
});

describe('skill levels, mastery and prestige (§3.3)', () => {
  it('follows the curve', () => {
    expect(skillStep(1)).toBe(78);
    expect(skillLevel(77)).toBe(1);
    expect(skillLevel(78)).toBe(2);
    expect(skillLevel(skillXPForLevel(100))).toBe(100);
  });

  it('names the tier and counts the stars', () => {
    expect(masteryTier(1).name).toBe('Initiate');
    expect(masteryTier(40).name).toBe('Artisan');
    expect(masteryTier(99).name).toBe('Grandmaster');
    expect(prestigeStars(99)).toBe(0);
    expect(prestigeStars(100)).toBe(1);
    expect(prestigeStars(124)).toBe(1);
    expect(prestigeStars(150)).toBe(3);
  });
});
