// ============================================================
// Equipable titles (build guide §3.4): every Milestone Rank's title, and
// the Accomplishment Titles that achievements unlock.
// ============================================================

import { achievementForTitle, CATEGORIES } from './achievements';
import { RANKS, type Rank } from './progression';

export interface TitleInfo {
  id: string;
  name: string;
  /** Where it comes from, shown in the title picker. */
  source: string;
}

export const rankTitleId = (rank: Rank) => `rank_${rank.index}`;

export function titleInfo(id: string): TitleInfo | null {
  const m = /^rank_(\d+)$/.exec(id);
  if (m) {
    const rank = RANKS[Number(m[1]) - 1];
    if (rank) return { id, name: rank.title, source: `Rank ${rank.numeral} · Level ${rank.level}` };
  }
  const a = achievementForTitle(id);
  if (a?.rewardTitle) return { id, name: a.rewardTitle, source: `${a.title} · ${CATEGORIES.find((c) => c.key === a.category)?.name ?? ''}` };
  return null;
}
