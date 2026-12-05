// ============================================================
// The artwork for every Milestone Rank and every achievement: struck
// medals and emblems, drawn as SVG from a few parts so each one is its
// own piece.
//
// - A medal's frame says its rarity: a beaded Bronze coin, a Silver
//   hexagon, a scalloped Gold rosette, a twelve-pointed Platinum star and
//   a rayed, aurora-lit Mythic star.
// - Its glyph says its family (a flame for streaks, a stopwatch for
//   speed), its ribbon says its target, and a guilloché rosette engraved
//   behind the glyph is drawn from the achievement's id, so no two match.
// - A rank's emblem says its era (a seal, wings, a shield in laurels, a
//   crowned star, a sun), its glyph is its own, and pips count its place
//   in the era.
//
// Colours are never literal: every fill is a var(--art-…) that app.css
// maps to the theme's tokens. The art is always struck in Dusk metals,
// whatever the theme, as a coin looks the same on any table; the svg
// carries data-theme="dark" for that. platform/widget.ts resolves the
// variables to paint the same art for the home-screen widget.
// ============================================================

import { ACHIEVEMENTS, type Achievement, type Rarity } from '../domain/achievements';
import { RANKS, type Rank } from '../domain/progression';
import { GLYPHS, type GlyphName } from './glyphs';

export type Metal = 'bronze' | 'silver' | 'gold' | 'plat' | 'myth' | 'stone';

export const METAL_OF: Record<Rarity, Metal> = { BRONZE: 'bronze', SILVER: 'silver', GOLD: 'gold', PLATINUM: 'plat', MYTHIC: 'myth' };
/** The metal each era's emblems are struck in. */
export const ERA_METAL: readonly Metal[] = ['bronze', 'silver', 'plat', 'gold', 'myth'];

const v = (metal: Metal, part: 'hi' | 'mid' | 'lo') => `var(--art-${metal}-${part})`;
const DEEP = 'var(--art-deep)';
const f = (x: number) => +x.toFixed(2);

/** A small, stable hash, to seed each medal's engraving. */
export function seed(id: string): number {
  let h = 2166136261;
  for (let i = 0; i < id.length; i++) h = Math.imul(h ^ id.charCodeAt(i), 16777619);
  return h >>> 0;
}

function polygon(n: number, rOuter: number, rInner: number, rotate = 0, cx = 60, cy = 60): string {
  const pts: string[] = [];
  const steps = rInner === rOuter ? n : n * 2;
  for (let i = 0; i < steps; i++) {
    const r = i % 2 && rInner !== rOuter ? rInner : rOuter;
    const a = ((rotate + (360 / steps) * i) * Math.PI) / 180;
    pts.push(`${f(cx + r * Math.sin(a))} ${f(cy - r * Math.cos(a))}`);
  }
  return `M${pts.join('L')}z`;
}

/** A circle with n round bumps on its edge. */
function scallops(n: number, r: number, depth: number): string {
  const pts: string[] = [];
  for (let i = 0; i <= n * 8; i++) {
    const a = (i / (n * 8)) * Math.PI * 2;
    const rr = r - depth + depth * Math.abs(Math.cos((a * n) / 2));
    pts.push(`${f(60 + rr * Math.sin(a))} ${f(60 - rr * Math.cos(a))}`);
  }
  return `M${pts.join('L')}z`;
}

/** The engraved rosette: a closed wave around the centre, seeded per medal. */
function guilloche(s: number, r: number, metal: Metal, cy = 60): string {
  const petals = 5 + (s % 9);
  const amp = 2 + ((s >>> 4) % 4);
  const turn = ((s >>> 8) % 360) * (Math.PI / 180);
  const layers = 2 + ((s >>> 12) % 2);
  let out = '';
  for (let k = 0; k < layers; k++) {
    const pts: string[] = [];
    for (let i = 0; i <= 180; i++) {
      const a = (i / 180) * Math.PI * 2;
      const rr = r - k * 4 + amp * Math.sin(petals * a + turn + k * 0.9);
      pts.push(`${f(60 + rr * Math.cos(a))} ${f(cy + rr * Math.sin(a))}`);
    }
    out += `<path d="M${pts.join('L')}z" style="fill:none;stroke:${v(metal, 'mid')};stroke-width:.7;opacity:${0.45 - k * 0.1}"/>`;
  }
  return out;
}

function gradients(uid: string, metal: Metal): string {
  return (
    `<defs><linearGradient id="${uid}m" x1="0" y1="0" x2=".35" y2="1">` +
    `<stop offset="0" style="stop-color:${v(metal, 'hi')}"/><stop offset=".55" style="stop-color:${v(metal, 'mid')}"/><stop offset="1" style="stop-color:${v(metal, 'lo')}"/></linearGradient>` +
    `<radialGradient id="${uid}d" cx=".5" cy=".38" r=".7"><stop offset="0" style="stop-color:${v(metal, 'lo')}"/><stop offset="1" style="stop-color:${DEEP}"/></radialGradient></defs>`
  );
}

function glyph(name: GlyphName, metal: Metal, size = 40, cy = 58): string {
  const k = size / 24;
  return (
    `<g transform="translate(${f(60 - size / 2)} ${f(cy - size / 2)}) scale(${f(k)})" style="fill:none;stroke:${v(metal, 'hi')};stroke-width:${f(2.6 / k)};stroke-linecap:round;stroke-linejoin:round">` +
    GLYPHS[name].replaceAll('class="fill"', `style="fill:${v(metal, 'hi')};stroke:none"`) +
    '</g>'
  );
}

function ribbon(label: string, metal: Metal, y = 92): string {
  const w = Math.max(30, label.length * 8 + 18);
  const x = 60 - w / 2;
  return (
    `<path d="M${f(x - 7)} ${y}h7v14h-7l4-7z M${f(x + w + 7)} ${y}h-7v14h7l-4-7z" style="fill:${v(metal, 'lo')}"/>` +
    `<rect x="${f(x)}" y="${y - 2}" width="${w}" height="16" rx="2" style="fill:${`url(#RIB)`}"/>` +
    `<text x="60" y="${y + 10}" text-anchor="middle" style="fill:${DEEP};font:600 11px var(--font-serif),serif;letter-spacing:.06em">${label}</text>`
  );
}

const svgOpen = (label: string, extra = '') =>
  `<svg class="art${extra}" data-theme="dark" viewBox="0 0 120 120" role="img" aria-label="${label.replace(/"/g, '&quot;')}">`;

// ---------- achievements ----------

/** The glyph of each achievement: its family's, or its own for a few. */
const FAMILY: [RegExp, GlyphName][] = [
  [/^stk_1$/, 'sunrise'],
  [/^stk_/, 'flame'],
  [/^days_/, 'sun'],
  [/^vol_/, 'check'],
  [/^hard_/, 'mountain'],
  [/^xp_/, 'star'],
  [/^boss_fast/, 'speed'],
  [/^boss_stk/, 'crown'],
  [/^boss_sub/, 'checklist'],
  [/^boss_no_reroll/, 'card'],
  [/^boss_/, 'swords'],
  [/^spd_max/, 'target'],
  [/^spd_boss/, 'bolt'],
  [/^spd_saved/, 'hourglass'],
  [/^spd_/, 'stopwatch'],
  [/^tmr_ses/, 'candle'],
  [/^tmr_/, 'clock'],
  [/^skl_prestige/, 'stars'],
  [/^skl_custom/, 'quill'],
  [/^skl_day/, 'wheel'],
  [/^skl_/, 'gem'],
  [/^poly_/, 'hive'],
  [/^rst_rec/, 'sparkle'],
  [/^rst_zero/, 'shield'],
  [/^rst_save/, 'phoenix'],
  [/^sch_fix/, 'calendar'],
  [/^sch_rol/, 'cycle'],
  [/^sch_any/, 'ring'],
  [/^sch_one/, 'flag'],
  [/^sub_/, 'checklist'],
  [/^qp_/, 'dice'],
  [/^bst_hard/, 'mountain'],
  [/^bst_/, 'bolt'],
  [/^eco_frz/, 'snowflake'],
  [/^eco_vac_max/, 'umbrella'],
  [/^eco_vac/, 'sofa'],
  [/^eco_ovf/, 'cup'],
  [/^rhy_dawn/, 'sunrise'],
  [/^rhy_night/, 'moon'],
  [/^rhy_wknd/, 'flag'],
  [/^rhy_low/, 'battery'],
  [/^rhy_comeback/, 'phoenix'],
  [/^rhy_overdrive/, 'rise'],
  [/^cal_newyear/, 'firework'],
  [/^cal_perfect/, 'calendarCheck'],
  [/^cal_4seasons/, 'seasons'],
  [/^cal_anniv/, 'cake'],
  [/^cal_backup/, 'padlock'],
  [/^sec_bullseye/, 'target'],
  [/^sec_buzzer/, 'bell'],
  [/^sec_boss_buzzer/, 'hourglass'],
  [/^sec_(ten|twenty)_day/, 'tornado'],
  [/^sec_4x/, 'supernova'],
  [/^sec_quad/, 'rose'],
  [/^sec_par/, 'barUp'],
  [/^sec_vac/, 'broom'],
  [/^sec_all_boost/, 'battery'],
  [/^sec_sub/, 'checklist'],
  [/^sec_leap/, 'leap'],
  [/^sec_3am/, 'moon'],
  [/^sec_full/, 'broom'],
];

/** The family glyph an achievement's id names, if any. */
export const familyOf = (id: string): GlyphName | undefined => FAMILY.find(([re]) => re.test(id))?.[1];

export function badgeGlyph(id: string): GlyphName {
  return familyOf(id) ?? 'star';
}

/** A short count for the ribbon: 7, 250, 1K, 2.5K, 1M. */
export function short(n: number): string {
  if (n >= 1_000_000) return `${+(n / 1_000_000).toFixed(1)}M`;
  if (n >= 1000) return `${+(n / 1000).toFixed(1)}K`;
  return String(n);
}

/** The ribbon of a medal: its target, in its own unit. Empty for one-off feats. */
export function badgeLabel(a: Achievement): string {
  if (a.target <= 1) return '';
  if (/^(tmr_\d|spd_saved)/.test(a.id)) return `${short(a.target)}H`;
  if (/^tmr_ses/.test(a.id)) return `${a.target}M`;
  if (/^skl_\d/.test(a.id)) return `L${a.target}`;
  if (/^cal_anniv/.test(a.id)) return `${Math.round(a.target / 365)}Y`;
  if (/^(stk|rst_zero)_/.test(a.id)) return `${short(a.target)}D`;
  return short(a.target);
}

function frame(tier: Rarity, uid: string, metal: Metal): string {
  const fill = `style="fill:url(#${uid}m)"`;
  const rim = `style="fill:none;stroke:${v(metal, 'hi')};stroke-width:1;opacity:.6"`;
  switch (tier) {
    case 'BRONZE': {
      let beads = '';
      for (let i = 0; i < 28; i++) {
        const a = (i / 28) * Math.PI * 2;
        beads += `<circle cx="${f(60 + 45 * Math.sin(a))}" cy="${f(60 - 45 * Math.cos(a))}" r="1.5" style="fill:${v(metal, 'hi')}"/>`;
      }
      return `<circle cx="60" cy="60" r="50" ${fill}/>${beads}`;
    }
    case 'SILVER':
      return `<path d="${polygon(6, 54, 54, 0)}" ${fill}/><path d="${polygon(6, 48, 48, 0)}" ${rim}/>`;
    case 'GOLD':
      return `<path d="${scallops(16, 54, 4)}" ${fill}/><circle cx="60" cy="60" r="45" ${rim}/>`;
    case 'PLATINUM':
      return `<path d="${polygon(12, 57, 47, 0)}" ${fill}/><circle cx="60" cy="60" r="44" ${rim}/>`;
    case 'MYTHIC':
      return (
        `<path d="${polygon(24, 59, 44, 7.5)}" style="fill:${v(metal, 'lo')};opacity:.55"/>` +
        `<path d="${polygon(8, 56, 42, 0)}" ${fill}/><circle cx="60" cy="60" r="41" ${rim}/>`
      );
  }
}

export interface ArtOptions {
  /** Draws the piece as yet unwon: its glyph faint, no shine; app.css dims its metal. */
  locked?: boolean;
  /** Makes gradient ids unique when many medals share a page. */
  uid?: string;
  /** The ribbon with the target or numeral; too small to read under 96px, so left off there. */
  ribbon?: boolean;
}

/** The medal of one achievement, as an SVG string. A hidden feat not yet found shows only a question. */
export function badgeArt(a: Achievement, { locked = false, uid = a.id, ribbon: withRibbon = true }: ArtOptions = {}): string {
  const masked = locked && a.isHidden;
  // A locked medal keeps a hint of its metal (the CSS dims it), so a Gold
  // waiting reads as Gold; a hidden feat is plain stone.
  const metal: Metal = masked ? 'stone' : METAL_OF[a.tier];
  const label = masked || !withRibbon ? '' : badgeLabel(a);
  const inner = a.tier === 'MYTHIC' ? 34 : 36;
  return (
    svgOpen(masked ? '?' : a.title, locked ? ' is-locked' : '') +
    gradients(uid, metal).replace('</defs>', `<linearGradient id="${uid}r" x1="0" y1="0" x2="0" y2="1"><stop offset="0" style="stop-color:${v(metal, 'hi')}"/><stop offset="1" style="stop-color:${v(metal, 'mid')}"/></linearGradient></defs>`) +
    frame(a.tier, uid, metal) +
    `<circle cx="60" cy="60" r="${inner}" style="fill:url(#${uid}d);stroke:${v(metal, 'lo')};stroke-width:1.5"/>` +
    (masked ? '' : guilloche(seed(a.id), inner - 5, metal)) +
    `<g style="opacity:${locked ? 0.55 : 1}">${glyph(masked ? 'question' : badgeGlyph(a.id), metal, label ? 34 : 40, label ? 55 : 60)}</g>` +
    (label ? ribbon(label, metal).replace('url(#RIB)', `url(#${uid}r)`) : '') +
    (locked ? '' : `<ellipse cx="44" cy="30" rx="16" ry="7" transform="rotate(-30 44 30)" style="fill:${v(metal, 'hi')};opacity:.18"/>`) +
    '</svg>'
  );
}

// ---------- ranks ----------

/** One glyph for each of the 25 ranks, in order. */
export const RANK_GLYPHS: readonly GlyphName[] = [
  'tablet', 'spark', 'plumb', 'bricks', 'sprout',
  'key', 'dividers', 'house', 'metronome', 'tower',
  'arch', 'tools', 'gear', 'pillar', 'lantern',
  'setSquare', 'summit', 'book', 'eye', 'crown',
  'tree', 'hourglass', 'orb', 'ascent', 'infinity',
];

function laurel(side: 1 | -1, metal: Metal): string {
  // A branch rising from the foot of the shield, leaves in pairs along it.
  const at = (t: number, r = 50) => [60 - side * r * Math.sin(t), 64 + r * Math.cos(t)] as const;
  const rad = (d: number) => (d * Math.PI) / 180;
  const [x0, y0] = at(rad(18));
  const [x1, y1] = at(rad(140));
  let out = `<path d="M${f(x0)} ${f(y0)}A50 50 0 0 ${side === 1 ? 1 : 0} ${f(x1)} ${f(y1)}" style="fill:none;stroke:${v(metal, 'lo')};stroke-width:1.6"/>`;
  for (let i = 0; i < 7; i++) {
    const t = rad(26 + i * 17);
    for (const off of [-5, 5]) {
      const [x, y] = at(t, 50 + off);
      const tangent = (Math.atan2(-Math.sin(t) * side * -1, -Math.cos(t)) * 180) / Math.PI;
      out += `<ellipse cx="${f(x)}" cy="${f(y)}" rx="${f(6 - i * 0.35)}" ry="2.4" transform="rotate(${f(tangent + side * off * 5)} ${f(x)} ${f(y)})" style="fill:${v(metal, off < 0 ? 'mid' : 'hi')}"/>`;
    }
  }
  return out;
}

function wing(side: 1 | -1, metal: Metal): string {
  const s = (x: number) => f(60 + side * x);
  let out = '';
  for (let i = 0; i < 4; i++) {
    const y = 40 + i * 9;
    out += `<path d="M${s(34)} ${y + 6}C${s(44 + i * 2)} ${y - 4} ${s(56 - i * 2)} ${y - 6} ${s(58 - i * 3)} ${y - 2}C${s(52 - i * 2)} ${y + 4} ${s(44)} ${y + 8} ${s(34)} ${y + 10}z" style="fill:${v(metal, i % 2 ? 'mid' : 'hi')}"/>`;
  }
  return out;
}

function emblem(era: number, uid: string, metal: Metal): string {
  const fill = `style="fill:url(#${uid}m)"`;
  switch (era) {
    case 1: {
      let beads = '';
      for (let i = 0; i < 32; i++) {
        const a = (i / 32) * Math.PI * 2;
        beads += `<circle cx="${f(60 + 43 * Math.sin(a))}" cy="${f(60 - 43 * Math.cos(a))}" r="1.3" style="fill:${v(metal, 'hi')}"/>`;
      }
      return `<circle cx="60" cy="60" r="48" ${fill}/>${beads}`;
    }
    case 2:
      return wing(1, metal) + wing(-1, metal) + `<circle cx="60" cy="60" r="38" ${fill}/>`;
    case 3:
      return laurel(1, metal) + laurel(-1, metal) + `<path d="M60 14l36 12v28c0 28-18 42-36 50-18-8-36-22-36-50V26z" ${fill}/>`;
    case 4:
      return (
        `<path d="${polygon(8, 54, 40, 22.5, 60, 64)}" ${fill}/>` +
        `<path d="M42 22l6 6 6-10 6 6 6-6 6 10 6-6-3 12H45z" style="fill:${v(metal, 'hi')}"/>`
      );
    default:
      return (
        `<path d="${polygon(32, 59, 46, 0)}" style="fill:${v(metal, 'mid')};opacity:.7"/>` +
        `<path d="${polygon(16, 54, 44, 11.25)}" style="fill:${v(metal, 'hi')};opacity:.85"/>` +
        `<circle cx="60" cy="60" r="44" ${fill}/>`
      );
  }
}

/** The emblem of one Milestone Rank, as an SVG string. */
export function rankArt(rank: Rank, { locked = false, uid = `rank${rank.index}`, ribbon: withRibbon = true }: ArtOptions = {}): string {
  const metal: Metal = ERA_METAL[rank.era - 1] ?? 'myth';
  const inner = rank.era === 3 ? 26 : rank.era === 2 ? 30 : 32;
  const cy = rank.era === 3 ? 54 : rank.era === 4 ? 64 : 60;
  const place = (rank.index - 1) % 5;
  let pips = '';
  for (let i = 0; i < 5; i++) {
    const x = 60 + (i - 2) * 7;
    pips += `<circle cx="${x}" cy="${cy + inner - 7}" r="1.8" style="fill:${i <= place ? v(metal, 'hi') : v(metal, 'lo')}"/>`;
  }
  return (
    svgOpen(rank.title, locked ? ' is-locked' : '') +
    gradients(uid, metal).replace('</defs>', `<linearGradient id="${uid}r" x1="0" y1="0" x2="0" y2="1"><stop offset="0" style="stop-color:${v(metal, 'hi')}"/><stop offset="1" style="stop-color:${v(metal, 'mid')}"/></linearGradient></defs>`) +
    emblem(rank.era, uid, metal) +
    `<circle cx="60" cy="${cy}" r="${inner}" style="fill:url(#${uid}d);stroke:${v(metal, 'lo')};stroke-width:1.5"/>` +
    guilloche(seed(`rank-${rank.index}`), inner - 4, metal, cy) +
    `<g style="opacity:${locked ? 0.55 : 1}">${glyph(RANK_GLYPHS[rank.index - 1] ?? 'star', metal, inner * 1.05, cy - 3)}</g>` +
    pips +
    (withRibbon ? ribbon(rank.numeral, metal, rank.era === 3 ? 100 : 98).replace('url(#RIB)', `url(#${uid}r)`) : '') +
    (locked ? '' : `<ellipse cx="46" cy="${cy - 22}" rx="12" ry="5" transform="rotate(-30 46 ${cy - 22})" style="fill:${v(metal, 'hi')};opacity:.16"/>`) +
    '</svg>'
  );
}

/** Every piece, for the tests and the gallery. */
export const allBadgeArt = () => ACHIEVEMENTS.map((a) => badgeArt(a));
export const allRankArt = () => RANKS.map((r) => rankArt(r));
