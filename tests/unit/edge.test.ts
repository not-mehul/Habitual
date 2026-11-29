// Edge cases from the guide's phase 5 checklist (§13): the clock, time zones,
// daylight saving and midnight. The zone is set first, so local time below
// is New York's, where clocks went back an hour on 1 November 2026.
process.env.TZ = 'America/New_York';

import { describe, expect, it } from 'vitest';
import { localDate } from '../../src/domain/dates';
import { clockBehind, completeTask, finishTaskTimer, ledgerToday, reconcile, startTaskTimer, undoCompletion } from '../../src/domain/engine';
import { at, started } from './fixtures';

describe('the clock (§12.2)', () => {
  it('pauses everything while the clock reads more than a day behind', () => {
    const fx = started('2026-11-02');
    let doc = completeTask(fx.doc, fx.task.id, {}, at('2026-11-05', 10)).doc;
    doc = reconcile(doc, at('2026-11-05', 11)).doc;
    const back = at('2026-11-03', 9);
    expect(clockBehind(doc, back)).toBe(true);
    expect(reconcile(doc, back).doc).toBe(doc); // nothing settled
    expect(() => completeTask(doc, fx.task.id, {}, back)).toThrow('clock-behind');
    // Within a day is a time zone, not tampering.
    expect(clockBehind(doc, at('2026-11-04', 20))).toBe(false);
  });

  it('never logs into a settled day when flying west across midnight', () => {
    const fx = started('2026-11-02');
    const doc = reconcile(fx.doc, at('2026-11-06', 0, 30)).doc; // the 5th is settled
    expect(doc.profile.lastEvaluatedDate).toBe('2026-11-05');
    // The local clock now says 23:30 on the 5th.
    const west = at('2026-11-05', 23, 30);
    expect(ledgerToday(doc, west)).toBe('2026-11-06');
    const r = completeTask(doc, fx.task.id, {}, west);
    expect(r.value.record.localDate).toBe('2026-11-06');
    // And it can still be undone that same ledger day.
    expect(undoCompletion(r.doc, r.value.record.id, west).doc.completions[0]!.isUndone).toBe(true);
  });

  it('counts the 25-hour day of a daylight-saving change as one day', () => {
    expect(new Date(2026, 10, 1, 12).getTimezoneOffset()).toBe(300); // EST after the change
    const fx = started('2026-10-31');
    const doc = reconcile(fx.doc, at('2026-11-03', 8)).doc;
    expect(doc.dailySummaries.map((s) => s.date)).toEqual(['2026-10-31', '2026-11-01', '2026-11-02']);
    expect(doc.skills[0]!.pausedRustDaysAccrued).toBe(3);
  });

  it('credits a timer that runs past midnight to the day it finishes', () => {
    const fx = started('2026-11-02', { timeXPConfig: { enabled: true, mode: 'DURATION_ADDITIVE', estimatedMinutes: 10, targetMinutes: null } });
    const start = at('2026-11-02', 23, 50);
    let doc = startTaskTimer(fx.doc, fx.task.id, start).doc;
    const end = at('2026-11-03', 0, 10);
    doc = reconcile(doc, end).doc;
    const r = finishTaskTimer(doc, end);
    expect(r.value.record).toMatchObject({ localDate: '2026-11-03', durationSecondsLogged: 1200, timeXP: 40 });
    expect(localDate(end)).toBe('2026-11-03');
  });
});
