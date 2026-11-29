import { describe, expect, it } from 'vitest';
import { buildLink, isKnownAction, parseLink } from '../../src/platform/links';

describe('links between the apps (style.md §14.1)', () => {
  it('answers habitual://open', () => {
    const link = parseLink('habitual://open?source=ledger', 'habitual');
    expect(link).toMatchObject({ app: 'habitual', action: 'open', source: 'ledger' });
    expect(isKnownAction(link!)).toBe(true);
  });

  it('builds links to its siblings', () => {
    expect(buildLink('ledger', 'open', {}, 'habitual')).toBe('ledger://open?source=habitual');
  });

  it('ignores links meant for another app', () => {
    expect(parseLink('ledger://add?city=Lisbon', 'habitual')).toBeNull();
  });
});
