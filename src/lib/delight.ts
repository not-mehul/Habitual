// Habitual's moments of delight and its easter eggs (style.md §11.3). The
// animations come from dusk-dawn and all of them respect reduced motion; the
// toast always says what happened, so nothing is only visual.

import { celebrate, createEggs, type CelebrateOptions } from 'dusk-dawn/expressive';
import { t } from '../i18n';
import { ui } from '../state/ui.svelte';

export const EGGS = ['konami', 'title', 'sisyphus', 'tally'] as const;
export type Egg = (typeof EGGS)[number];

const eggs = createEggs('habitual', EGGS);

/** Laurels and stars, in the warm accents. */
export const LAURELS: CelebrateOptions = {
  shapes: ['sunny', 'cookie-9', 'soft-burst', 'gem', 'flower'],
  colours: ['--accent-bright', '--accent-amber', '--accent-sage', '--scale-2'],
};

/** An easter egg hatches: its toast, with the count the first time it's found. */
export function hatch(id: Egg, message: string): void {
  const { isNew, found, total } = eggs.find(id);
  ui.notify(isNew ? `${message} ${t('egg.found', { found, total })}` : message, 'celebrate');
}

export function eggsFound(): number {
  return eggs.found().length;
}

/** A real accomplishment: a flurry of laurels, from where it happened. */
export function cheer(origin?: Element | null, options: CelebrateOptions = {}): void {
  void celebrate({ ...LAURELS, origin: origin ?? undefined, ...options });
}
