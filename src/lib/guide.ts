// How Habitual works: the guide in the Profile, one short section per
// idea, and the one-time tips on Today that open it at their section.

import type { IconName } from '../domain/icons';
import type { MessageKey } from '../i18n';

export const GUIDE = [
  { id: 'xp', icon: 'star', title: 'guide.xpTitle', text: 'guide.xp' },
  { id: 'streak', icon: 'flame', title: 'guide.streakTitle', text: 'guide.streak' },
  { id: 'ranks', icon: 'crown', title: 'guide.ranksTitle', text: 'guide.ranks' },
  { id: 'rust', icon: 'rust', title: 'guide.rustTitle', text: 'guide.rust' },
  { id: 'boosts', icon: 'zap', title: 'guide.boostsTitle', text: 'guide.boosts' },
  { id: 'boss', icon: 'swords', title: 'guide.bossTitle', text: 'guide.boss' },
  { id: 'timer', icon: 'timer', title: 'guide.timerTitle', text: 'guide.timer' },
  { id: 'vacation', icon: 'umbrella', title: 'guide.vacationTitle', text: 'guide.vacation' },
  { id: 'skip', icon: 'skipForward', title: 'guide.skipTitle', text: 'guide.skip' },
  { id: 'badges', icon: 'award', title: 'guide.badgesTitle', text: 'guide.badges' },
] as const satisfies readonly { id: string; icon: IconName; title: MessageKey; text: MessageKey }[];

export type GuideSection = (typeof GUIDE)[number]['id'];

/** The one-time tips: each shows on Today the first time its thing happens. */
export const TIPS = ['boss', 'freeze'] as const;
export type Tip = (typeof TIPS)[number];
