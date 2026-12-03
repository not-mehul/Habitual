// Which badges to put in front of someone: the ones nearest to winning,
// and the latest won. Shared by the profile, the cabinet and the widget.

import { ACHIEVEMENTS, progressOf, type Achievement } from '../domain/achievements';
import { facts } from '../domain/facts';
import type { HabitualDoc } from '../domain/types';

export interface Near {
  badge: Achievement;
  count: number;
  /** 0–1. */
  fraction: number;
}

/** The locked, visible badges closest to unlocking, most nearly won first. */
export function closest(doc: HabitualDoc, now: Date, limit = 3): Near[] {
  const f = facts(doc, now);
  return ACHIEVEMENTS.filter((a) => !a.isHidden && !doc.achievements[a.id] && a.target > 1)
    .map((badge) => {
      const count = progressOf(badge, f);
      return { badge, count, fraction: count / badge.target };
    })
    .filter((x) => x.fraction < 1)
    .sort((a, b) => b.fraction - a.fraction || a.badge.target - a.count - (b.badge.target - b.count))
    .slice(0, limit);
}

/** The badges won, newest first. */
export function latest(doc: HabitualDoc, limit = 3): Achievement[] {
  return ACHIEVEMENTS.filter((a) => doc.achievements[a.id])
    .sort((a, b) => doc.achievements[b.id]!.unlockedAt.localeCompare(doc.achievements[a.id]!.unlockedAt))
    .slice(0, limit);
}
