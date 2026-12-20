// ============================================================
// The words of a check-in, in a notification or on Today's card. One
// place for both, so the card and the nudge say the same thing. The
// facts come from src/domain/checkin.ts and the notification plan.
// ============================================================

import type { CheckIn } from '../domain/checkin';
import type { PlannedNotification } from '../domain/notifications';
import { t, timeOfDay, type MessageKey } from '../i18n';

type Params = Record<string, string | number>;

/** "5 min", "1 h", "1 h 20 min". */
export function minutesText(minutes: number): string {
  const m = Math.max(1, Math.round(minutes));
  if (m < 60) return t('checkin.min', { minutes: m });
  return m % 60 ? t('checkin.hm', { h: Math.floor(m / 60), m: m % 60 }) : t('checkin.h', { h: m / 60 });
}

/** When the day ends, in words: "midnight", or "2:00 AM". */
export function endsText(endsAt: number): string {
  return endsAt === 0 ? t('settings.midnight').toLowerCase() : timeOfDay(`2026-01-01T0${endsAt}:00:00`);
}

/** Minutes as words, and the sentence about the suggested task. */
function withLead(p: Params): Params {
  const out: Params = { ...p };
  if (typeof p.minutes === 'number') out.minutes = minutesText(p.minutes);
  if (typeof p.total === 'number') out.total = minutesText(p.total);
  if (typeof p.endsAt === 'number') out.ends = endsText(p.endsAt);
  out.lead = p.task ? t(p.meets ? 'checkin.lead.meets' : 'checkin.lead.start', out) : t('checkin.lead.none');
  return out;
}

const pair = (base: string, p: Params): { title: string; body: string } => ({
  title: t(`${base}.title` as MessageKey, p),
  body: t(`${base}.body` as MessageKey, p),
});

/** The day's nudge, with a streak riding on it or not. */
function nudge(p: Params, variant: number) {
  const streak = Number(p.streak ?? 0);
  return pair(streak > 0 ? `checkin.nudge.streak.${variant}` : `checkin.nudge.fresh.${variant}`, { ...p, count: streak });
}

function lastCall(p: Params, variant: number, { card = false } = {}) {
  const streak = Number(p.streak ?? 0);
  const words = streak > 0 ? pair(`checkin.lastCall.${variant}`, { ...p, count: streak }) : pair('checkin.lastCall.partial', p);
  if (streak > 0) {
    const freezes = Number(p.freezes ?? 0);
    // On the card it's always said; in a notification, only when there's no fallback.
    if (freezes === 0) words.body = `${words.body} ${t('checkin.noFreeze')}`;
    else if (card) words.body = `${words.body} ${t('checkin.freezeCovers', { count: freezes })}`;
  }
  return words;
}

function comeBack(p: Params, variant: number) {
  if (!p.task) return { title: t('notify.comeBackTitle', { count: Number(p.count ?? 0) }), body: t(Number(p.count ?? 0) >= 7 ? 'notify.comeBackLongBody' : 'notify.comeBackBody') };
  return pair(`checkin.comeBack.${variant}`, p);
}

function morning(p: Params, variant: number) {
  return pair(`checkin.morning.${variant}`, p);
}

/** A planned notification's title and body. */
export function notificationWords(n: PlannedNotification): { title: string; body: string } {
  const p = withLead({ count: n.count ?? 0, ...(n.params ?? {}) });
  const v = n.variant ?? 0;
  switch (n.kind) {
    case 'dailyNudge':
      return nudge(p, v);
    case 'morningPlan':
      return morning(p, v);
    case 'lastCall':
      return lastCall(p, v);
    case 'comeBack':
      return comeBack(p, v);
    case 'rustWarning':
      return { title: t('notify.rustTitle', { skill: n.subject }), body: p.task ? t('checkin.rustBody', p) : t('notify.rustBody', { count: n.count ?? 0 }) };
    case 'taskReminder':
      return { title: n.subject, body: p.task ? t('checkin.taskBody', p) : t('notify.taskBody') };
    case 'bossExpiring':
      return { title: t('notify.bossExpiringTitle'), body: p.task ? t('checkin.bossBody', p) : t('notify.bossExpiringBody', { title: n.subject }) };
  }
}

/**
 * Today's check-in card: an eyebrow, a title, the stakes in a line, and a
 * label for the task it suggests. The task itself is its own row below,
 * so the line doesn't name it again.
 */
export function checkInWords(c: CheckIn, endsAt: number): { eyebrow: string; title: string; body: string; pick: string } {
  const s = c.suggestion;
  const p = withLead({
    xp: c.xpLeft,
    streak: c.streak,
    next: c.streak + 1,
    count: c.kind === 'comeBack' ? c.away : c.kind === 'morning' ? c.dueCount : c.streak,
    total: c.dueMinutes,
    freezes: c.freezes,
    earned: c.goal - c.xpLeft,
    endsAt,
    ...(s ? { task: s.task.title, minutes: s.minutes, taskXP: s.xp, meets: s.meetsGoal ? 1 : 0 } : {}),
  });
  let title: string;
  let body: string;
  if (c.kind === 'morning' && c.dueCount > 0) {
    title = morning(p, c.variant).title;
    // The first wording's title already says how much is due.
    body = c.variant === 0 ? '' : t('checkin.card.morning', p);
  } else if (c.kind === 'lastCall') {
    title = lastCall(p, c.variant).title;
    body = c.streak > 0 ? t('checkin.card.lastCall', p) : t('checkin.card.lastCallPartial', p);
    if (c.streak > 0) body = `${body} ${c.freezes ? t('checkin.freezeCovers', { count: c.freezes }) : t('checkin.noFreeze')}`;
  } else if (c.kind === 'comeBack') {
    title = comeBack(p, c.variant).title;
    body = t('checkin.card.comeBack');
  } else {
    title = nudge(p, c.variant).title;
    body = c.streak > 0 ? t('checkin.card.progressStreak', p) : t('checkin.card.progressFresh', p);
  }
  const pick = !s ? '' : s.meetsGoal ? t('checkin.pick.meets') : c.kind === 'morning' || c.kind === 'comeBack' ? t('checkin.pick.quickest') : t('checkin.pick.next');
  return { eyebrow: t(`checkin.eyebrow.${c.kind}` as MessageKey), title, body, pick };
}
