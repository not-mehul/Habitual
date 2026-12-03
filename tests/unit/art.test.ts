import { describe, expect, it } from 'vitest';
import { ACHIEVEMENTS } from '../../src/domain/achievements';
import { RANKS } from '../../src/domain/progression';
import { allBadgeArt, allRankArt, badgeArt, badgeLabel, familyOf, rankArt, RANK_GLYPHS, short } from '../../src/art/art';
import { GLYPHS } from '../../src/art/glyphs';

const byId = (id: string) => ACHIEVEMENTS.find((a) => a.id === id)!;

describe('artwork', () => {
  it('gives every rank its own emblem and its own glyph', () => {
    expect(RANK_GLYPHS).toHaveLength(RANKS.length);
    expect(new Set(RANK_GLYPHS).size).toBe(RANKS.length);
    expect(new Set(allRankArt()).size).toBe(RANKS.length);
  });

  it('gives every achievement its own medal, from a named family', () => {
    expect(new Set(allBadgeArt()).size).toBe(ACHIEVEMENTS.length);
    for (const a of ACHIEVEMENTS) {
      const glyph = familyOf(a.id);
      expect(glyph, a.id).toBeDefined();
      expect(GLYPHS[glyph!], a.id).toBeTruthy();
    }
  });

  it('never uses a literal colour', () => {
    for (const svg of [...allBadgeArt(), ...allRankArt()]) {
      expect(svg.replace(/url\(#[^)]+\)/g, '')).not.toMatch(/#[0-9a-f]{3,8}\b|rgba?\(|hsla?\(/i);
      expect(svg).toMatch(/var\(--art-/);
    }
  });

  it('balances its markup', () => {
    for (const svg of [...allBadgeArt(), ...allRankArt()]) {
      expect(svg.match(/<g[ >]/g)?.length ?? 0).toBe(svg.match(/<\/g>/g)?.length ?? 0);
      expect(svg.startsWith('<svg')).toBe(true);
      expect(svg.endsWith('</svg>')).toBe(true);
    }
  });

  it('keeps a locked piece’s metal, marked locked, and a hidden feat hidden in stone', () => {
    const hidden = ACHIEVEMENTS.find((a) => a.isHidden)!;
    const locked = badgeArt(hidden, { locked: true });
    expect(locked).toContain('--art-stone-');
    expect(locked).not.toContain(hidden.title);
    expect(badgeArt(hidden)).toContain(hidden.title);
    const gold = badgeArt(byId('stk_60'), { locked: true });
    expect(gold).toContain('--art-gold-');
    expect(gold).toContain('is-locked');
    expect(rankArt(RANKS[24]!, { locked: true })).toContain('is-locked');
  });

  it('labels the ribbon in the target’s own unit', () => {
    expect(short(2500)).toBe('2.5K');
    expect(short(1_000_000)).toBe('1M');
    expect(badgeLabel(byId('stk_30'))).toBe('30D');
    expect(badgeLabel(byId('tmr_100h'))).toBe('100H');
    expect(badgeLabel(byId('skl_50'))).toBe('L50');
    expect(badgeLabel(byId('cal_anniv_2'))).toBe('2Y');
    expect(badgeLabel(byId('vol_1000'))).toBe('1K');
    expect(badgeLabel(byId('vol_1'))).toBe('');
  });

  it('keeps gradient ids apart when medals share a page', () => {
    const a = badgeArt(byId('vol_1'), { uid: 'x1-' });
    const b = badgeArt(byId('vol_1'), { uid: 'x2-' });
    expect(a).toContain('id="x1-m"');
    expect(b).toContain('id="x2-m"');
  });
});
