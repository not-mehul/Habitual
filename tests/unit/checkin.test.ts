import { describe, expect, it } from 'vitest';
import { checkIn, hoursLeft, suggest, taskMinutes, taskXP, variantFor, VARIANTS } from '../../src/domain/checkin';
import { completeTask, createTask, startVacation } from '../../src/domain/engine';
import { lastCallTime, planNotifications, type PlannedNotification } from '../../src/domain/notifications';
import type { HabitualDoc } from '../../src/domain/types';
import { checkInWords, minutesText, notificationWords } from '../../src/lib/checkinWords';
import { at, started, taskInput } from './fixtures';

const local = (d: Date) => `${d.getMonth() + 1}/${d.getDate()} ${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
const kinds = (plan: PlannedNotification[], kind: string) => plan.filter((n) => n.kind === kind);
const EMOJI = /\p{Extended_Pictographic}/u;

/** One skill with an any-time Easy task, plus a daily Medium chore of 20 minutes due from the 2nd. */
function withChore(date = '2026-11-02') {
  const fx = started(date);
  const made = createTask(
    fx.doc,
    taskInput(fx.skill.id, {
      title: 'Sweep the floor',
      effortTier: 'MEDIUM',
      scheduleMode: 'FIXED',
      scheduleRule: { kind: 'daily' },
      startDate: date,
      timeXPConfig: { enabled: false, mode: 'DURATION_ADDITIVE', estimatedMinutes: 20, targetMinutes: null },
    }),
    at(date, 9),
  );
  return { ...fx, doc: made.doc, chore: made.value };
}

const withStreak = (doc: HabitualDoc, streak: number, freezes = 1): HabitualDoc => ({
  ...doc,
  profile: { ...doc.profile, currentStreak: streak, tokens: { ...doc.profile.tokens, streakFreezes: freezes } },
});

describe('the suggestion', () => {
  it('puts work that is due first, then what meets the goal soonest', () => {
    const fx = withChore();
    expect(suggest(fx.doc, '2026-11-02', 150)?.task.title).toBe('Sweep the floor');
    // Nothing due: the any-time task, which alone meets a small goal.
    const done = completeTask(fx.doc, fx.chore.id, {}, at('2026-11-02', 10)).doc;
    const s = suggest(done, '2026-11-02', 10)!;
    expect(s.task.title).toBe('Wipe the counters');
    expect(s.meetsGoal).toBe(true);
  });

  it('estimates minutes and XP as the task would earn them now', () => {
    const fx = withChore();
    expect(taskMinutes(fx.task)).toBe(5); // Easy, no estimate
    expect(taskMinutes(fx.chore)).toBe(20);
    expect(taskXP(fx.doc, fx.chore)).toBe(35);
    expect(taskXP(fx.doc, { ...fx.chore, isBoostedThisWeek: true })).toBe(61); // 35 × 1.75
  });

  it('keeps a day’s wording steady and in range', () => {
    expect(variantFor('dailyNudge:2026-11-02')).toBe(variantFor('dailyNudge:2026-11-02'));
    const seen = new Set(Array.from({ length: 30 }, (_, i) => variantFor(`dailyNudge:2026-11-${String(i + 1).padStart(2, '0')}`)));
    expect([...seen].every((v) => v >= 0 && v < VARIANTS)).toBe(true);
    expect(seen.size).toBe(VARIANTS);
  });
});

describe('the check-in on Today', () => {
  it('plans the morning, checks in on progress, and makes the last call', () => {
    const fx = withChore();
    const doc = withStreak(fx.doc, 4);
    expect(checkIn(doc, '2026-11-02', at('2026-11-02', 9))?.kind).toBe('morning');
    expect(checkIn(doc, '2026-11-02', at('2026-11-02', 14))?.kind).toBe('progress');
    const late = checkIn(doc, '2026-11-02', at('2026-11-02', 21, 30))!;
    expect(late.kind).toBe('lastCall');
    expect(late.streak).toBe(4);
    expect(late.suggestion?.task.title).toBe('Sweep the floor');
    // With nothing at stake, the evening is only a check-in.
    expect(checkIn(fx.doc, '2026-11-02', at('2026-11-02', 21, 30))?.kind).toBe('progress');
  });

  it('welcomes someone back with the smallest step', () => {
    const fx = withChore();
    const doc = completeTask(fx.doc, fx.task.id, {}, at('2026-11-02', 10)).doc;
    const c = checkIn(doc, '2026-11-05', at('2026-11-05', 15))!;
    expect(c.kind).toBe('comeBack');
    expect(c.away).toBe(3);
    expect(c.suggestion?.task.title).toBe('Wipe the counters');
  });

  it('says nothing once the goal is met, on vacation, or with no tasks', () => {
    const fx = withChore();
    let doc: HabitualDoc = { ...fx.doc, profile: { ...fx.doc.profile, activeDailyXPGoal: 15 } };
    doc = completeTask(doc, fx.task.id, {}, at('2026-11-02', 10)).doc;
    expect(checkIn(doc, '2026-11-02', at('2026-11-02', 11))).toBeNull();
    const away: HabitualDoc = { ...fx.doc, profile: { ...fx.doc.profile, tokens: { ...fx.doc.profile.tokens, vacationDays: 2 } } };
    expect(checkIn(startVacation(away, '2026-11-02', 2, at('2026-11-02', 9)).doc, '2026-11-02', at('2026-11-02', 12))).toBeNull();
    expect(checkIn({ ...fx.doc, tasks: [] }, '2026-11-02', at('2026-11-02', 12))).toBeNull();
  });

  it('counts the hours to the day’s end, late days included', () => {
    expect(hoursLeft(at('2026-11-02', 21), 0)).toBe(3);
    expect(hoursLeft(at('2026-11-02', 23), 2)).toBe(3);
    expect(hoursLeft(at('2026-11-03', 1), 2)).toBe(1);
  });
});

describe('the check-ins in the plan', () => {
  it('names the task and the streak in the day’s nudge', () => {
    const fx = withChore();
    const plan = planNotifications(withStreak(fx.doc, 6), at('2026-11-02', 9));
    const nudge = kinds(plan, 'dailyNudge')[0]!;
    expect(nudge.taskId).toBe(fx.chore.id);
    expect(nudge.params).toMatchObject({ xp: 150, streak: 6, task: 'Sweep the floor', minutes: 20, taskXP: 35 });
    // Tomorrow's streak isn't known yet, so it isn't promised.
    expect(kinds(plan, 'dailyNudge')[1]!.params?.streak).toBe(0);
  });

  it('plans the morning only on days with something due, before the day begins', () => {
    const fx = withChore();
    const plan = planNotifications(fx.doc, at('2026-11-02', 7));
    expect(kinds(plan, 'morningPlan').map((n) => local(n.at))).toEqual(['11/2 08:30', '11/3 08:30']);
    expect(kinds(plan, 'morningPlan')[0]!.params).toMatchObject({ count: 1, total: 20, task: 'Sweep the floor' });
    // Only an any-time task: nothing is due, so no plan.
    expect(kinds(planNotifications(started('2026-11-02').doc, at('2026-11-02', 7)), 'morningPlan')).toHaveLength(0);
    // Something already done today: the morning is past.
    const busy = completeTask(fx.doc, fx.task.id, {}, at('2026-11-02', 7, 30)).doc;
    expect(kinds(planNotifications(busy, at('2026-11-02', 7, 30)), 'morningPlan').map((n) => local(n.at))).toEqual(['11/3 08:30']);
  });

  it('makes the last call while a streak rides on the day, before quiet hours', () => {
    const fx = withChore();
    const doc = withStreak(fx.doc, 5, 0);
    const call = kinds(planNotifications(doc, at('2026-11-02', 9)), 'lastCall');
    expect(call.map((n) => local(n.at))).toEqual(['11/2 21:00']);
    expect(call[0]!.params).toMatchObject({ streak: 5, next: 6, freezes: 0, endsAt: 0 });
    // No streak and nothing earned: nothing at stake, no call.
    expect(kinds(planNotifications(fx.doc, at('2026-11-02', 9)), 'lastCall')).toHaveLength(0);
    // Days ending at 2am put it at 23:00, inside quiet hours: it comes just before them.
    const late: HabitualDoc = { ...doc, settings: { ...doc.settings, dayEndsAt: 2 } };
    expect(lastCallTime(late.settings)).toBe('21:30');
    const open: HabitualDoc = { ...late, settings: { ...late.settings, notificationToggles: { ...late.settings.notificationToggles, quietHours: false } } };
    expect(lastCallTime(open.settings)).toBe('23:00');
    // A nudge set within the hour before it: one is enough.
    const near: HabitualDoc = { ...doc, settings: { ...doc.settings, dailyNudgeTime: '20:30' } };
    expect(kinds(planNotifications(near, at('2026-11-02', 9)), 'lastCall')).toHaveLength(0);
  });

  it('suggests the quickest task in a skill going rusty', () => {
    const fx = started('2026-11-02', {}, 3);
    const rust = kinds(planNotifications(fx.doc, at('2026-11-02', 8)), 'rustWarning')[0]!;
    expect(rust.taskId).toBe(fx.task.id);
    expect(notificationWords(rust).body).toContain('Wipe the counters would keep it fresh');
  });
});

describe('the words', () => {
  it('stay restrained: specific, no exclamation marks, no emoji', () => {
    const fx = withChore();
    const doc = withStreak(fx.doc, 6, 0);
    const plan = planNotifications(doc, at('2026-11-02', 7));
    const back = planNotifications(completeTask(fx.doc, fx.task.id, {}, at('2026-11-02', 7)).doc, at('2026-11-02', 7));
    const all = [...plan, ...kinds(back, 'comeBack')];
    for (const kind of ['dailyNudge', 'morningPlan', 'lastCall', 'comeBack']) expect(kinds(all, kind).length).toBeGreaterThan(0);
    for (const n of all) {
      const { title, body } = notificationWords(n);
      expect(title.length).toBeGreaterThan(0);
      expect(`${title} ${body}`).not.toMatch(/[!{}]/);
      expect(`${title} ${body}`).not.toMatch(EMOJI);
    }
    expect(notificationWords(kinds(plan, 'lastCall')[0]!).body).toContain('No Streak Freeze to fall back on.');
  });

  it('vary from day to day', () => {
    const fx = withChore();
    const nudges = kinds(planNotifications(withStreak(fx.doc, 3), at('2026-11-02', 9)), 'dailyNudge').slice(0, 10);
    expect(new Set(nudges.map((n) => notificationWords(n).title)).size).toBeGreaterThan(1);
  });

  it('give the card the task, the stakes and the fallback', () => {
    const fx = withChore();
    const c = checkIn(withStreak(fx.doc, 4, 2), '2026-11-02', at('2026-11-02', 21, 30))!;
    const w = checkInWords(c, 0);
    expect(w.eyebrow).toBe('Last call');
    // The task is its own row on the card, so the line gives the stakes.
    expect(w.body).toBe('150 XP to go before midnight. A Streak Freeze would cover tonight; you have 2.');
    expect(w.pick).toBe('A good start');
    const morning = checkInWords(checkIn(fx.doc, '2026-11-02', at('2026-11-02', 9))!, 0);
    expect(morning.pick).toBe('Quickest way in');
    expect(minutesText(5)).toBe('5 min');
    expect(minutesText(80)).toBe('1 h 20 min');
    expect(minutesText(120)).toBe('2 h');
  });
});
