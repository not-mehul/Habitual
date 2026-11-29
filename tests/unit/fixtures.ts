import { emptyDoc } from '../../src/domain/doc';
import { createSkill, createTask, reconcile, type TaskInput } from '../../src/domain/engine';
import type { HabitualDoc } from '../../src/domain/types';

/** Local noon (or the given hour) on a YYYY-MM-DD date. */
export function at(date: string, hour = 12, minute = 0): Date {
  const [y, m, d] = date.split('-').map(Number) as [number, number, number];
  return new Date(y, m - 1, d, hour, minute);
}

export function taskInput(skillId: string, patch: Partial<TaskInput> = {}): TaskInput {
  return {
    skillId,
    title: 'Wipe the counters',
    notes: '',
    effortTier: 'EASY',
    timeXPConfig: { enabled: false, mode: 'DURATION_ADDITIVE', estimatedMinutes: null, targetMinutes: null },
    scheduleMode: 'REPEATABLE_ANYTIME',
    scheduleRule: null,
    startDate: null,
    subTasks: [],
    ...patch,
  };
}

/** A document started on `date` with one skill and one anytime task. */
export function started(date = '2026-11-02', patch: Partial<TaskInput> = {}, freshness = 10) {
  const now = at(date, 9);
  let doc: HabitualDoc = reconcile(emptyDoc(), now).doc;
  const s = createSkill(doc, { name: 'Kitchen', icon: 'utensils', freshnessWindowDays: freshness }, now);
  doc = s.doc;
  const t = createTask(doc, taskInput(s.value.id, patch), now);
  return { doc: t.doc, skill: s.value, task: t.value };
}
