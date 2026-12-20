// Turns what the engine reports into words: one toast at a time, the most
// important thing first, with a celebration for the moments that earn one
// (style.md §11.3: real accomplishments, once each).

import { floatUp, puff } from './motion';
import type { EngineEvent } from '../domain/engine';
import { weekdayLong, t } from '../i18n';
import { habitual } from '../state/habitual.svelte';
import { ui, type ToastAction } from '../state/ui.svelte';
import { cheer } from './delight';
import type { LocalDate } from '../domain/dates';
import { tick } from 'dusk-dawn';

const dayName = (date: LocalDate) => {
  const [y, m, d] = date.split('-').map(Number) as [number, number, number];
  return weekdayLong(new Date(y, m - 1, d).getDay());
};

const TOKEN_KEY = { streakFreezes: 'token.freeze', vacationDays: 'token.vacation', rerollTokens: 'token.reroll' } as const;

/** The one line worth saying about a batch of events, and whether it deserves confetti. */
export function headline(events: readonly EngineEvent[]): { message: string; celebrate: boolean } | null {
  const feats = events.filter((e): e is Extract<EngineEvent, { type: 'achievement' }> => e.type === 'achievement');
  const featLine = feats.length === 1 ? t('event.feat', { title: feats[0]!.achievement.title }) : feats.length > 1 ? t('event.feats', { count: feats.length, title: feats[0]!.achievement.title }) : '';
  const grand = feats.some((e) => e.achievement.tier !== 'BRONZE');
  const rest = headlineWithoutFeats(events);
  if (featLine) return { message: rest ? `${rest.message} ${featLine}` : featLine, celebrate: grand || !!rest?.celebrate };
  return rest;
}

function headlineWithoutFeats(events: readonly EngineEvent[]): { message: string; celebrate: boolean } | null {
  const find = <K extends EngineEvent['type']>(type: K) => events.find((e): e is Extract<EngineEvent, { type: K }> => e.type === type);
  const defeated = find('bossDefeated');
  if (defeated) return { message: t('event.bossDefeated', { title: habitual.task(defeated.taskId)?.title ?? '' }), celebrate: true };
  const rank = events.filter((e): e is Extract<EngineEvent, { type: 'rankUp' }> => e.type === 'rankUp').at(-1);
  if (rank) return { message: t('event.rankUp', { numeral: rank.rank.numeral, title: rank.rank.title }), celebrate: true };
  const paragon = find('paragon');
  if (paragon) return { message: t('event.paragon', { tier: paragon.tier }), celebrate: true };
  const level = find('levelUp');
  if (level) return { message: t('event.levelUp', { level: level.level }), celebrate: true };
  const mastery = find('masteryTier');
  if (mastery) {
    const skill = habitual.skill(mastery.skillId);
    return { message: t('event.mastery', { tier: mastery.tier, skill: skill?.name ?? '' }), celebrate: true };
  }
  const spawned = find('bossSpawned');
  if (spawned) return { message: t('event.bossSpawned', { title: habitual.task(spawned.taskId)?.title ?? '' }), celebrate: false };
  if (find('bossExpired')) return { message: t('event.bossExpired'), celebrate: false };
  if (find('bossAwaitingHardTask')) return { message: t('event.bossAwaiting'), celebrate: false };
  const goal = find('goalMet');
  if (goal) return { message: t('event.goalMet', { goal: goal.goal }), celebrate: true };
  if (find('tooFastForSpeedBonus')) return { message: t('event.tooFast'), celebrate: false };
  if (find('parHint')) return { message: t('event.parHint'), celebrate: false };
  const cleared = find('rustCleared');
  if (cleared) return { message: t('event.rustCleared', { skill: habitual.skill(cleared.skillId)?.name ?? '' }), celebrate: false };
  const skillLevel = find('skillLevelUp');
  if (skillLevel) return { message: t('event.skillLevel', { skill: habitual.skill(skillLevel.skillId)?.name ?? '', level: skillLevel.level }), celebrate: false };
  const broken = find('streakBroken');
  if (broken) return { message: t('event.streakBroken', { count: broken.streak, day: dayName(broken.date) }), celebrate: false };
  const frozen = events.filter((e): e is Extract<EngineEvent, { type: 'streakFrozen' }> => e.type === 'streakFrozen');
  if (frozen.length) {
    return { message: t('event.streakFrozen', { count: frozen.length, left: habitual.profile.tokens.streakFreezes }), celebrate: false };
  }
  const earned = find('tokenEarned');
  if (earned) {
    const what = t(TOKEN_KEY[earned.token], { count: earned.count });
    return {
      message: earned.overflowXP ? t('event.tokenOverflow', { what, xp: earned.overflowXP }) : t('event.tokenEarned', { what }),
      celebrate: false,
    };
  }
  const rusty = events.filter((e) => e.type === 'skillRusty');
  if (rusty.length === 1) return { message: t('event.skillRusty', { skill: habitual.skill(rusty[0]!.skillId)?.name ?? '' }), celebrate: false };
  if (rusty.length > 1) return { message: t('event.skillsRusty', { count: rusty.length }), celebrate: false };
  const applied = find('goalApplied');
  if (applied) return { message: t('event.goalApplied', { goal: applied.goal }), celebrate: false };
  const week = find('weekReset');
  if (week) return { message: t('event.weekReset', { count: week.boosts }), celebrate: false };
  if (find('vacationEnded')) return { message: t('event.vacationEnded'), celebrate: false };
  return null;
}

/** Events that arrive on their own: on launch, at midnight, after a setting changes. */
export function announce(events: readonly EngineEvent[]): void {
  const line = headline(events);
  if (!line) return;
  ui.notify(line.message, line.celebrate ? 'celebrate' : 'info');
  if (line.celebrate) cheer();
}

/** After a completion: the XP, any news, and Undo. */
export function announceCompletion(xp: number, title: string, events: readonly EngineEvent[], undo: () => void, origin?: Element | null): void {
  const line = headline(events);
  const gained = t('complete.toast', { xp, title });
  const action: ToastAction = { label: t('action.undo'), run: undo };
  ui.notify(line ? `${gained} ${line.message}` : gained, line?.celebrate ? 'celebrate' : 'success', action);
  // The XP floats up from where it was won; then a tick under the thumb and
  // a small puff, or the milestone's flurry and buzz (which cheer plays).
  floatUp(origin, `+${xp} XP`);
  if (line?.celebrate) cheer(origin);
  else {
    tick();
    puff(origin);
  }
}
