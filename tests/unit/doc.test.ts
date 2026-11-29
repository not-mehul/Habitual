import { describe, expect, it } from 'vitest';
import { auditTotals, emptyDoc, migrate, SCHEMA_VERSION } from '../../src/domain/doc';
import { completeTask } from '../../src/domain/engine';
import { at, started } from './fixtures';

describe('the document', () => {
  it('round-trips through JSON', () => {
    const { doc, task } = started();
    const done = completeTask(doc, task.id, {}, at('2026-11-02')).doc;
    expect(migrate(JSON.parse(JSON.stringify(done)))).toEqual(done);
  });

  it('fills in what an older or partial save lacks', () => {
    const doc = migrate({ profile: { totalProfileXP: 0, tokens: { streakFreezes: 9 } }, skills: [] });
    expect(doc.schemaVersion).toBe(SCHEMA_VERSION);
    expect(doc.profile.tokens.streakFreezes).toBe(3); // capped
    expect(doc.profile.unlockedTitleIds).toEqual(['rank_1']);
    expect(doc.settings).toMatchObject({ theme: 'system', onboarded: false, dailyNudgeTime: '19:00' });
  });

  it('refuses something that is not a Habitual document', () => {
    expect(() => migrate({ entries: [] })).toThrow();
    expect(() => migrate(null)).toThrow();
  });

  it('re-derives XP totals from the ledger when they drift', () => {
    const { doc, task } = started();
    const done = completeTask(doc, task.id, {}, at('2026-11-02')).doc;
    const drifted = { ...done, profile: { ...done.profile, totalProfileXP: 9999 }, skills: done.skills.map((s) => ({ ...s, totalSkillXP: 1 })) };
    const fixed = auditTotals(drifted);
    expect(fixed.profile.totalProfileXP).toBe(15);
    expect(fixed.skills[0]!.totalSkillXP).toBe(15);
    const fresh = emptyDoc();
    expect(auditTotals(fresh)).toBe(fresh);
  });
});
