// ============================================================
// The Energy Filter and Quick Pick (build guide §8.2.3–4).
// ============================================================

import type { LocalDate } from './dates';
import type { Random } from './boss';
import { drawWeighted } from './boss';
import type { HabitualDoc, Task } from './types';

export interface EnergyFilter {
  lowEnergy: boolean;
  dueOnly: boolean;
  rustRecovery: boolean;
  /** Empty for every skill. */
  skillIds: string[];
}

export const NO_FILTER: EnergyFilter = { lowEnergy: false, dueOnly: false, rustRecovery: false, skillIds: [] };

export const isFiltering = (f: EnergyFilter) => f.lowEnergy || f.dueOnly || f.rustRecovery || f.skillIds.length > 0;

/** Easy, or ten minutes or less by its estimate or par. */
export function isLowEnergy(task: Task): boolean {
  const cfg = task.timeXPConfig;
  return task.effortTier === 'EASY' || (cfg.estimatedMinutes !== null && cfg.estimatedMinutes <= 10) || (cfg.targetMinutes !== null && cfg.targetMinutes <= 10);
}

/** Every switched-on filter must hold. */
export function matchesFilter(doc: HabitualDoc, task: Task, f: EnergyFilter, today: LocalDate): boolean {
  if (f.lowEnergy && !isLowEnergy(task)) return false;
  if (f.dueOnly && !(task.nextDueDate !== null && task.nextDueDate <= today)) return false;
  if (f.skillIds.length && !f.skillIds.includes(task.skillId)) return false;
  if (f.rustRecovery) {
    const skill = doc.skills.find((s) => s.id === task.skillId);
    if (!skill || skill.rustStatus === 'ACTIVE') return false;
  }
  return true;
}

/** Quick Pick's weights: a little more for what is due, overdue, or in a skill that needs polish. */
export function quickPickWeight(doc: HabitualDoc, task: Task, today: LocalDate): number {
  let w = 1;
  if (task.nextDueDate !== null && task.nextDueDate < today) w += 1;
  else if (task.nextDueDate === today) w += 0.75;
  const skill = doc.skills.find((s) => s.id === task.skillId);
  if (skill && skill.rustStatus !== 'ACTIVE') w += 0.75;
  return w;
}

/** Draws from the tasks on screen; "Pick another" passes the last pick to avoid it while there is a choice. */
export function quickPick(doc: HabitualDoc, tasks: readonly Task[], today: LocalDate, random: Random, avoid?: string): Task | null {
  const pool = tasks.length > 1 && avoid ? tasks.filter((t) => t.id !== avoid) : tasks;
  return drawWeighted(pool, (t) => quickPickWeight(doc, t, today), random);
}
