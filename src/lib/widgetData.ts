// What the home-screen widgets show, worked out from the document: plain
// lines for the Android side to lay out, and which art to paint.

import { ACHIEVEMENTS } from '../domain/achievements';
import { ledgerToday } from '../domain/engine';
import { ERAS, profileProgress, RANKS, rankForLevel, rankName } from '../domain/progression';
import { isDue, isOverdue } from '../domain/schedule';
import type { HabitualDoc } from '../domain/types';
import { n, t } from '../i18n';
import { closest } from './badges';

export interface WidgetLines {
  xp: string;
  goal: string;
  streak: string;
  status: string;
  /** 0–100. */
  goalPercent: string;
  next: string;
  rankEyebrow: string;
  rankTitle: string;
  level: string;
  levelPercent: string;
  badge: string;
}

export interface WidgetArt {
  rank: number;
  /** The badge nearest to being won, with how far along (0–1), or null when none is left. */
  badge: { id: string; fraction: number } | null;
}

export function widgetData(doc: HabitualDoc, now: Date): { lines: WidgetLines; art: WidgetArt } {
  const today = ledgerToday(doc, now);
  const p = doc.profile;
  // As Today counts them: today's completions, and the streak with today once the goal is met.
  const xp = doc.completions.filter((r) => r.localDate === today && !r.isUndone).reduce((sum, r) => sum + r.totalXPAwarded, 0);
  const goal = p.activeDailyXPGoal;
  const streak = p.currentStreak + (xp >= goal ? 1 : 0);
  const progress = profileProgress(p.totalProfileXP);
  const rank = rankForLevel(progress.level);
  const due = doc.tasks
    .filter((task) => !task.isArchived && isDue(task, today))
    .sort((a, b) => Number(isOverdue(b, today)) - Number(isOverdue(a, today)) || (a.nextDueDate ?? '').localeCompare(b.nextDueDate ?? '') || a.title.localeCompare(b.title));
  const shown = due.slice(0, 3).map((task) => task.title);
  const near = closest(doc, now, 1)[0];
  const won = Object.keys(doc.achievements).length;

  return {
    lines: {
      xp: n(xp),
      goal: `/ ${n(goal)} XP`,
      streak: String(streak),
      status: xp >= goal ? t('widget.goalMet') : t('today.toGo', { xp: n(goal - xp) }),
      goalPercent: String(Math.round(Math.min(1, xp / Math.max(1, goal)) * 100)),
      next: due.length ? t('widget.next', { tasks: shown.join(' · ') }) + (due.length > shown.length ? ` ${t('widget.more', { count: due.length - shown.length })}` : '') : t('widget.nothingDue'),
      rankEyebrow: t('profile.rankEra', { numeral: rank.numeral, era: ERAS[rank.era - 1] ?? '' }),
      rankTitle: rankName(progress.level),
      level: `${t('profile.level', { level: progress.level })} · ${t('profile.toNext', { xp: n(progress.toNext), level: progress.level + 1 })}`,
      levelPercent: String(Math.round(progress.fraction * 100)),
      badge: near
        ? t('widget.badge', { title: near.badge.title, count: n(near.count), target: n(near.badge.target) })
        : t('badges.count', { unlocked: won, total: ACHIEVEMENTS.length }),
    },
    art: { rank: Math.min(rank.index, RANKS.length), badge: near ? { id: near.badge.id, fraction: near.fraction } : null },
  };
}
