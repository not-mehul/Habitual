// ============================================================
// The home-screen widgets (Android): Today, and Rank & badges. The
// native side (HabitualWidgetPlugin.java) keeps what was last sent and
// draws it; this file sends it whenever the document is saved and when
// the app comes back. It also takes the tasks ticked off on the Today
// widget, for the app to count.
//
// The rank emblem and the nearest badge are the app's own SVG art
// (src/art), painted here to PNG: each var(--art-…) is resolved from a
// probe struck in the same Dusk metals, as the art always is.
// ============================================================

import { Capacitor, registerPlugin } from '@capacitor/core';
import { badgeArt, rankArt } from '../art/art';
import { ACHIEVEMENTS } from '../domain/achievements';
import { RANKS } from '../domain/progression';
import type { HabitualDoc } from '../domain/types';
import { widgetData, type WidgetArt, type WidgetLines } from '../lib/widgetData';

/** A task ticked off on the Today widget, and when (ms since the epoch). */
export interface WidgetTick {
  taskId: string;
  at: number;
}

interface WidgetIO {
  update(options: { lines: WidgetLines; images: Partial<Record<'rank' | 'badge', string>> }): Promise<void>;
  takeTicks(): Promise<{ ticks: WidgetTick[] }>;
}

const Widget = registerPlugin<WidgetIO>('HabitualWidget');

/** PNG sizes: enough for the widget's 76dp emblem and 30dp badge at xxxhdpi. */
const RANK_PX = 304;
const BADGE_PX = 128;

let lastLines = '';
let lastArt = '';

/** Resolves every var(--…) in an SVG string, and reads the amber of the progress ring, from a probe of the art. */
function resolve(svg: string): { svg: string; amber: string } {
  const probe = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  probe.setAttribute('class', 'art');
  probe.setAttribute('data-theme', 'dark');
  probe.style.position = 'absolute';
  document.body.append(probe);
  const style = getComputedStyle(probe);
  const resolved = svg.replace(/var\((--[\w-]+)\)/g, (_, name: string) => style.getPropertyValue(name).trim().replaceAll('"', "'") || 'currentColor');
  const amber = style.getPropertyValue('--accent-amber').trim();
  probe.remove();
  return { svg: resolved.replace('<svg ', '<svg xmlns="http://www.w3.org/2000/svg" '), amber };
}

/** Paints an art SVG to a PNG, base64 without its data: prefix. A locked piece is dimmed, with its progress drawn round it. */
async function paint(svg: string, px: number, locked?: { fraction: number }): Promise<string> {
  const { svg: resolved, amber } = resolve(svg);
  const image = new Image();
  image.src = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(resolved)}`;
  await image.decode();
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = px;
  const ctx = canvas.getContext('2d')!;
  const inset = locked ? px * 0.07 : 0;
  // As .art.is-locked in app.css.
  if (locked) ctx.filter = 'saturate(0.3) brightness(0.62)';
  ctx.drawImage(image, inset, inset, px - 2 * inset, px - 2 * inset);
  ctx.filter = 'none';
  if (locked && locked.fraction > 0) {
    ctx.lineWidth = px * 0.05;
    ctx.lineCap = 'round';
    ctx.strokeStyle = amber;
    ctx.beginPath();
    ctx.arc(px / 2, px / 2, px / 2 - ctx.lineWidth, -Math.PI / 2, -Math.PI / 2 + 2 * Math.PI * Math.min(1, locked.fraction));
    ctx.stroke();
  }
  return canvas.toDataURL('image/png').split(',')[1] ?? '';
}

/** The widget art as PNGs (exported for the check in tests/e2e). */
export async function widgetImages(art: WidgetArt): Promise<Partial<Record<'rank' | 'badge', string>>> {
  const rank = RANKS[art.rank - 1];
  const badge = art.badge && ACHIEVEMENTS.find((a) => a.id === art.badge!.id);
  return {
    ...(rank ? { rank: await paint(rankArt(rank, { uid: 'w-rank-' }), RANK_PX) } : {}),
    ...(badge ? { badge: await paint(badgeArt(badge, { locked: true, uid: 'w-badge-' }), BADGE_PX, { fraction: art.badge!.fraction }) } : {}),
  };
}

/** Sends the widgets what they show, if it changed. Never throws. */
export async function refreshWidgets(doc: HabitualDoc, now: Date): Promise<void> {
  if (!Capacitor.isNativePlatform() || !doc.settings.onboarded) return;
  const { lines, art } = widgetData(doc, now);
  const linesKey = JSON.stringify(lines);
  // The art changes only with the rank, the nearest badge, or a step of its progress.
  const artKey = JSON.stringify({ rank: art.rank, badge: art.badge?.id, step: Math.round((art.badge?.fraction ?? 0) * 40) });
  if (linesKey === lastLines && artKey === lastArt) return;
  try {
    await Widget.update({ lines, images: artKey === lastArt ? {} : await widgetImages(art) });
    lastLines = linesKey;
    lastArt = artKey;
  } catch (err) {
    console.warn('The widgets could not be updated:', err);
  }
}

/** The tasks ticked off on the widget since the app last looked, oldest first; the widget forgets them. */
export async function takeWidgetTicks(): Promise<WidgetTick[]> {
  if (!Capacitor.isNativePlatform()) return [];
  try {
    const { ticks } = await Widget.takeTicks();
    return (ticks ?? [])
      .filter((x) => typeof x?.taskId === 'string' && Number.isFinite(x.at))
      .sort((a, b) => a.at - b.at);
  } catch (err) {
    console.warn('The widget ticks could not be read:', err);
    return [];
  }
}
