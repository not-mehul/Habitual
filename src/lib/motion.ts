// ============================================================
// Habitual's motion (style.md §11): small, physical moments that answer a
// touch or mark something worth marking. Everything here is a one-shot,
// nothing loops, nothing makes anyone wait, and under reduced motion all
// of it is skipped (Svelte transitions run in no time). The toast always
// says in words what the motion shows.
// ============================================================

import type { Action } from 'svelte/action';
import { cubicIn, cubicOut } from 'svelte/easing';
import type { TransitionConfig } from 'svelte/transition';
import { celebrate, play, prefersReducedMotion, spring, type Flourish } from 'dusk-dawn/expressive';

const reduced = () => typeof window === 'undefined' || prefersReducedMotion();
/** The settle curve the spatial springs fall back to, for keyframes with more than two steps. */
const SETTLE = 'cubic-bezier(0.16, 1, 0.3, 1)';

/**
 * A row leaving its list (a task done, a filter narrowing it away): it
 * slips aside and folds up, ease-in and without a bounce, as leaving
 * things do (§11.2). It can't be pressed on its way out.
 */
export function leave(node: HTMLElement): TransitionConfig {
  node.inert = true;
  if (reduced()) return { duration: 0 };
  const height = node.offsetHeight;
  return {
    duration: 240,
    easing: cubicIn,
    css: (t, u) => `opacity: ${t}; transform: translateX(${u * 28}px); height: ${t * height}px; min-height: 0; overflow: hidden;`,
  };
}

/** A row arriving in a list after it first drew (Undo brings a task back, a record joins Done): it rises into place. */
export function arrive(node: HTMLElement): TransitionConfig {
  if (reduced()) return { duration: 0 };
  // Marked new for a moment, for what draws itself as it arrives (the Done tick).
  node.classList.add('is-new');
  setTimeout(() => node.classList.remove('is-new'), 1200);
  const height = node.offsetHeight;
  const { duration } = spring('spatial-default');
  return {
    duration: Math.max(280, duration),
    easing: cubicOut,
    css: (t, u) => `opacity: ${t}; transform: translateY(${u * 10}px); height: ${Math.min(1, t * 1.6) * height}px; min-height: 0; overflow: hidden;`,
  };
}

/** A panel arriving or leaving whole (the Boss Project spawning, or beaten): it scales a touch and fades. */
export function panel(node: HTMLElement, { out = false }: { out?: boolean } = {}): TransitionConfig {
  if (out) node.inert = true;
  if (reduced()) return { duration: 0 };
  return {
    duration: out ? 220 : 420,
    easing: out ? cubicIn : cubicOut,
    css: (t, u) => `opacity: ${t}; transform: scale(${1 - u * 0.06}) translateY(${u * (out ? -8 : 12)}px);`,
  };
}

/**
 * Plays a flourish on an element when a value it shows changes the way
 * that matters: the streak climbing, the HP of a Boss dropping, a level
 * reached. Never on the first draw, so returning to a screen is quiet.
 */
export const flourishOn: Action<Element, { value: number | string; play: Flourish; when?: 'up' | 'down' | 'change' }> = (node, params) => {
  let last = params.value;
  return {
    update(next) {
      const { value, when = 'up' } = next;
      const moved = when === 'change' ? value !== last : typeof value === 'number' && typeof last === 'number' && (when === 'up' ? value > last : value < last);
      if (moved) play(node, next.play);
      last = value;
    },
  };
};

/** Session-long memory of which lists have already settled in, so they do it once (§11.2). */
const settled = new Set<string>();

/**
 * Lists settle in one after another the first time they appear in a
 * session (`.dd-stagger`), and never again on a return to the tab.
 */
export const staggerOnce: Action<HTMLElement, string> = (node, key) => {
  if (settled.has(key) || reduced()) return;
  settled.add(key);
  node.classList.add('dd-stagger');
  // Off once they're in, so a row added later doesn't wait for its place in the queue.
  const timer = setTimeout(() => node.classList.remove('dd-stagger'), 1200);
  return { destroy: () => clearTimeout(timer) };
};

/**
 * The XP a completion earned, floating up from where it was won and
 * fading. Hidden from screen readers: the toast says it.
 */
export function floatUp(origin: Element | null | undefined, text: string): void {
  if (!origin || !origin.isConnected || reduced()) return;
  const box = origin.getBoundingClientRect();
  if (!box.width) return;
  const el = document.createElement('span');
  el.className = 'xp-float';
  el.textContent = text;
  el.setAttribute('aria-hidden', 'true');
  el.style.left = `${box.left + box.width / 2}px`;
  el.style.top = `${box.top}px`;
  document.body.append(el);
  const done = () => el.remove();
  if (typeof el.animate !== 'function') return void setTimeout(done, 0);
  el.animate(
    [
      { transform: 'translate(-50%, 0) scale(0.6)', opacity: 0 },
      { transform: 'translate(-50%, -26px) scale(1.12)', opacity: 1, offset: 0.3 },
      { transform: 'translate(-50%, -38px) scale(1)', opacity: 1, offset: 0.65 },
      { transform: 'translate(-50%, -58px) scale(0.96)', opacity: 0 },
    ],
    { duration: 1100, easing: SETTLE },
  ).finished.then(done, done);
}

/** A small puff of shapes from a check button: the everyday "done", smaller than a milestone's flurry. */
export function puff(origin: Element | null | undefined): void {
  if (!origin || !origin.isConnected || reduced()) return;
  void celebrate({
    origin,
    count: 12,
    spread: 0.35,
    duration: 700,
    feel: false,
    shapes: ['circle', 'sunny', 'cookie-4'],
    colours: ['--accent-amber', '--accent-bright', '--accent-sage'],
  });
}

/**
 * The check button fills and its tick draws itself while the work is
 * saved. A row that stays (a task done any time) lets go after a moment.
 */
export function markTicked(button: Element | null | undefined): () => void {
  if (!(button instanceof HTMLElement)) return () => undefined;
  button.classList.add('is-ticked');
  play(button, 'pop');
  const clear = () => button.classList.remove('is-ticked');
  setTimeout(clear, 900);
  return clear;
}
