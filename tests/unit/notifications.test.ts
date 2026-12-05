import { describe, expect, it } from 'vitest';
import { completeTask, startVacation } from '../../src/domain/engine';
import { deferQuiet, inQuietHours, notificationId, planNotifications } from '../../src/domain/notifications';
import type { HabitualDoc } from '../../src/domain/types';
import { at, started } from './fixtures';

const kinds = (plan: ReturnType<typeof planNotifications>, kind: string) => plan.filter((n) => n.kind === kind);
const local = (d: Date) => `${d.getMonth() + 1}/${d.getDate()} ${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;

describe('quiet hours (§9.5)', () => {
  it('wraps past midnight and defers to the end', () => {
    expect(inQuietHours(at('2026-11-02', 23), '22:00', '07:00')).toBe(true);
    expect(inQuietHours(at('2026-11-02', 6, 59), '22:00', '07:00')).toBe(true);
    expect(inQuietHours(at('2026-11-02', 7), '22:00', '07:00')).toBe(false);
    expect(inQuietHours(at('2026-11-02', 13), '12:00', '14:00')).toBe(true);
    expect(local(deferQuiet(at('2026-11-02', 23), '22:00', '07:00'))).toBe('11/3 07:00');
    expect(local(deferQuiet(at('2026-11-02', 3), '22:00', '07:00'))).toBe('11/2 07:00');
    expect(notificationId('a')).toBe(notificationId('a'));
    expect(notificationId('a')).not.toBe(notificationId('b'));
  });
});

describe('the plan (§9)', () => {
  it('nudges at the set time for a month, not today once the goal is met', () => {
    const fx = started('2026-11-02', {}, 10);
    let plan = planNotifications(fx.doc, at('2026-11-02', 9));
    const nudges = kinds(plan, 'dailyNudge').map((n) => local(n.at));
    expect(nudges.slice(0, 7)).toEqual(['11/2 19:00', '11/3 19:00', '11/4 19:00', '11/5 19:00', '11/6 19:00', '11/7 19:00', '11/8 19:00']);
    expect(nudges).toHaveLength(30);
    let doc: HabitualDoc = { ...fx.doc, profile: { ...fx.doc.profile, activeDailyXPGoal: 15 } };
    doc = completeTask(doc, fx.task.id, {}, at('2026-11-02', 10)).doc;
    plan = planNotifications(doc, at('2026-11-02', 10));
    expect(local(kinds(plan, 'dailyNudge')[0]!.at)).toBe('11/3 19:00');
    // Past its time today, it waits for tomorrow.
    expect(local(kinds(planNotifications(fx.doc, at('2026-11-02', 20)), 'dailyNudge')[0]!.at)).toBe('11/3 19:00');
  });

  it('skips vacation days and moves rust warnings past them', () => {
    const fx = started('2026-11-02', {}, 5);
    let doc: HabitualDoc = { ...fx.doc, profile: { ...fx.doc.profile, tokens: { ...fx.doc.profile.tokens, vacationDays: 2 } } };
    // 5-day window, nothing done: 2 left on the 5th, 1 left on the 6th.
    let rust = kinds(planNotifications(doc, at('2026-11-02', 8)), 'rustWarning');
    expect(rust.map((n) => `${n.count} ${local(n.at)}`)).toEqual(['2 11/5 09:00', '1 11/6 09:00']);
    // Done today, the countdown starts after tomorrow.
    const done = completeTask(doc, fx.task.id, {}, at('2026-11-02', 8)).doc;
    expect(kinds(planNotifications(done, at('2026-11-02', 8)), 'rustWarning').map((n) => `${n.count} ${local(n.at)}`)).toEqual(['2 11/6 09:00', '1 11/7 09:00']);
    doc = startVacation(doc, '2026-11-03', 2, at('2026-11-02', 8)).doc;
    const plan = planNotifications(doc, at('2026-11-02', 8));
    rust = kinds(plan, 'rustWarning');
    expect(rust.map((n) => `${n.count} ${local(n.at)}`)).toEqual(['2 11/7 09:00', '1 11/8 09:00']);
    expect(kinds(plan, 'dailyNudge').map((n) => local(n.at))).not.toContain('11/3 19:00');
  });

  it('reminds of a task on its due date, and warns a day before a Boss runs out', () => {
    const fx = started('2026-11-02', { scheduleMode: 'ROLLING', scheduleRule: { kind: 'rolling', days: 3 }, startDate: '2026-11-04' });
    let doc: HabitualDoc = { ...fx.doc, tasks: fx.doc.tasks.map((t) => ({ ...t, reminderTimes: ['23:30'] })) };
    doc = {
      ...doc,
      bossProjectState: { ...doc.bossProjectState, status: 'ACTIVE', activeTaskId: fx.task.id, expiresAtTimestamp: at('2026-11-09', 9).toISOString() },
    };
    const plan = planNotifications(doc, at('2026-11-02', 8));
    // 23:30 is in quiet hours: it waits until 07:00.
    expect(kinds(plan, 'taskReminder').map((n) => local(n.at))).toEqual(['11/5 07:00']);
    expect(kinds(plan, 'bossExpiring').map((n) => local(n.at))).toEqual(['11/8 09:00']);
    const quiet = { ...doc, settings: { ...doc.settings, notificationToggles: { ...doc.settings.notificationToggles, quietHours: false, bossAlerts: false } } };
    const p2 = planNotifications(quiet, at('2026-11-02', 8));
    expect(kinds(p2, 'taskReminder').map((n) => local(n.at))).toEqual(['11/4 23:30']);
    expect(kinds(p2, 'bossExpiring')).toHaveLength(0);
  });
});

describe('while the app stays closed', () => {
  it('says so after some quiet days, in place of the nudge', () => {
    const fx = started('2026-11-02', {}, 30);
    const doc = completeTask(fx.doc, fx.task.id, {}, at('2026-11-02', 10)).doc;
    const plan = planNotifications(doc, at('2026-11-02', 10));
    const back = kinds(plan, 'comeBack').map((n) => `${n.count} ${local(n.at)}`);
    expect(back).toEqual(['2 11/4 19:00', '4 11/6 19:00', '7 11/9 19:00', '14 11/16 19:00', '21 11/23 19:00', '28 11/30 19:00']);
    expect(kinds(plan, 'dailyNudge').map((n) => local(n.at))).not.toContain('11/4 19:00');
  });

  it('reminds of a Fixed task on its days ahead, from today if it is overdue', () => {
    const fx = started('2026-11-02', { scheduleMode: 'FIXED', scheduleRule: { kind: 'weekdays', days: [1] }, startDate: '2026-10-26' });
    const doc: HabitualDoc = { ...fx.doc, tasks: fx.doc.tasks.map((t) => ({ ...t, reminderTimes: ['08:00'], nextDueDate: '2026-10-26' })) };
    const plan = planNotifications(doc, at('2026-11-03', 7));
    expect(kinds(plan, 'taskReminder').map((n) => local(n.at))).toEqual(['11/9 08:00', '11/16 08:00', '11/23 08:00', '11/30 08:00']);
  });

  it('plans the small hours of a late day on the next calendar date', () => {
    const fx = started('2026-11-02', { scheduleMode: 'ROLLING', scheduleRule: { kind: 'rolling', days: 3 }, startDate: '2026-11-04' });
    const doc: HabitualDoc = {
      ...fx.doc,
      settings: { ...fx.doc.settings, dayEndsAt: 3, notificationToggles: { ...fx.doc.settings.notificationToggles, quietHours: false } },
      tasks: fx.doc.tasks.map((t) => ({ ...t, reminderTimes: ['01:30'] })),
    };
    // 01:00 on the 3rd is still the 2nd's day, whose nudge has gone by.
    const plan = planNotifications(doc, at('2026-11-03', 1));
    expect(local(kinds(plan, 'dailyNudge')[0]!.at)).toBe('11/3 19:00');
    expect(kinds(plan, 'taskReminder').map((n) => local(n.at))).toEqual(['11/5 01:30']);
  });
});
