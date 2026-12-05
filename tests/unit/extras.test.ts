import { describe, expect, it } from 'vitest';
import { bossCandidates } from '../../src/domain/boss';
import { completionsCsv, csvField } from '../../src/domain/csv';
import { migrate } from '../../src/domain/doc';
import { completeTask, createTask, setTaskPinned, undoCompletion, updateTask } from '../../src/domain/engine';
import { planNotifications } from '../../src/domain/notifications';
import type { HabitualDoc } from '../../src/domain/types';
import { at, started, taskInput } from './fixtures';

describe('several reminders', () => {
  it('keeps up to three valid times, in order, and none for an any-time task', () => {
    const fx = started('2026-11-02', { scheduleMode: 'ROLLING', scheduleRule: { kind: 'rolling', days: 2 } });
    const input = taskInput(fx.skill.id, { scheduleMode: 'ROLLING', scheduleRule: { kind: 'rolling', days: 2 }, reminderTimes: ['18:00', '08:00', '08:00', '25:00', '12:00', '20:00'] });
    const doc = updateTask(fx.doc, fx.task.id, input, at('2026-11-02', 9)).doc;
    expect(doc.tasks[0]!.reminderTimes).toEqual(['08:00', '12:00', '18:00']);
    const anytime = createTask(doc, taskInput(fx.skill.id, { reminderTimes: ['08:00'] }), at('2026-11-02', 9)).value;
    expect(anytime.reminderTimes).toEqual([]);
  });

  it('reminds at each time on the due day', () => {
    const fx = started('2026-11-02', { scheduleMode: 'ROLLING', scheduleRule: { kind: 'rolling', days: 2 }, startDate: '2026-11-03' });
    const doc: HabitualDoc = {
      ...fx.doc,
      tasks: fx.doc.tasks.map((t) => ({ ...t, reminderTimes: ['08:00', '18:00'] })),
    };
    const times = planNotifications(doc, at('2026-11-02', 9))
      .filter((n) => n.kind === 'taskReminder')
      .map((n) => `${n.at.getDate()} ${n.at.getHours()}`);
    expect(times).toEqual(['3 8', '3 18']);
  });

  it('reads an older save with one reminder', () => {
    const fx = started('2026-11-02');
    const old = JSON.parse(JSON.stringify(fx.doc)) as Record<string, unknown> & { tasks: Record<string, unknown>[] };
    old.tasks = old.tasks.map((t) => {
      const copy: Record<string, unknown> = { ...t, reminderTime: '07:30' };
      delete copy.reminderTimes;
      delete copy.pinned;
      return copy;
    });
    const doc = migrate(old);
    expect(doc.tasks[0]!.reminderTimes).toEqual(['07:30']);
    expect(doc.tasks[0]!.pinned).toBe(false);
  });
});

describe('pinning', () => {
  it('pins and unpins a task', () => {
    const fx = started('2026-11-02');
    const pinned = setTaskPinned(fx.doc, fx.task.id, true).doc;
    expect(pinned.tasks[0]!.pinned).toBe(true);
    expect(setTaskPinned(pinned, fx.task.id, false).doc.tasks[0]!.pinned).toBe(false);
  });
});

describe('the CSV of completions', () => {
  it('has a row for each live completion, oldest first', () => {
    const fx = started('2026-11-02');
    let doc = completeTask(fx.doc, fx.task.id, {}, at('2026-11-02', 10, 5)).doc;
    doc = completeTask(doc, fx.task.id, {}, at('2026-11-02', 11)).doc;
    doc = undoCompletion(doc, doc.completions[1]!.id, at('2026-11-02', 11, 1)).doc;
    const lines = completionsCsv(doc).trimEnd().split('\r\n');
    expect(lines[0]).toBe('date,time,task,skill,effort,schedule,minutes,timer,xp,boosted,boss,quick_pick');
    expect(lines).toHaveLength(2);
    expect(lines[1]).toBe('2026-11-02,10:05,Wipe the counters,Kitchen,easy,repeatable anytime,0,false,15,false,false,false');
  });

  it('quotes what needs it, and never lets a spreadsheet run a cell', () => {
    expect(csvField('Pots, pans')).toBe('"Pots, pans"');
    expect(csvField('The "big" clean')).toBe('"The ""big"" clean"');
    expect(csvField('=SUM(A1)')).toBe("'=SUM(A1)");
    expect(csvField(12)).toBe('12');
  });
});

describe('Medium Boss Projects', () => {
  it('draw a Medium task only when allowed and there is no Hard one', () => {
    const fx = started('2026-11-02', { effortTier: 'MEDIUM' });
    expect(bossCandidates(fx.doc)).toHaveLength(0);
    const allowed: HabitualDoc = { ...fx.doc, settings: { ...fx.doc.settings, bossMediumFallback: true } };
    expect(bossCandidates(allowed).map((t) => t.id)).toEqual([fx.task.id]);
    const withHard = createTask(allowed, taskInput(fx.skill.id, { title: 'Deep clean', effortTier: 'HARD' }), at('2026-11-02', 9));
    expect(bossCandidates(withHard.doc).map((t) => t.id)).toEqual([withHard.value.id]);
  });
});
