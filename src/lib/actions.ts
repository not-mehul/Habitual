// The few actions that several screens offer, with their toasts.

import { RuleError } from '../domain/engine';
import type { Task } from '../domain/types';
import { t } from '../i18n';
import { habitual } from '../state/habitual.svelte';
import { ui } from '../state/ui.svelte';
import { announceCompletion } from './announce';

/** Duration tasks ask how long they took; everything else completes at once. */
export function asksForTime(task: Task): boolean {
  return task.timeXPConfig.enabled && task.timeXPConfig.mode !== 'SPEED_BONUS';
}

function fail(err: unknown): void {
  console.warn(err);
  const code = err instanceof RuleError ? err.code : null;
  const key =
    code === 'not-today'
      ? 'error.undoTomorrow'
      : code === 'archived'
        ? 'error.archived'
        : code === 'no-boosts'
          ? 'error.noBoosts'
          : code === 'rusty'
            ? 'error.rustyBoost'
            : 'error.save';
  ui.notify(t(key), 'error');
}

export async function undo(recordId: string): Promise<void> {
  try {
    const record = await habitual.undo(recordId);
    ui.notify(t('complete.undone', { xp: record.totalXPAwarded }), 'info');
  } catch (err) {
    fail(err);
  }
}

export async function complete(task: Task, options: { durationSeconds?: number } = {}, origin?: Element | null): Promise<boolean> {
  try {
    const { record, events } = await habitual.complete(task.id, options);
    announceCompletion(record.totalXPAwarded, task.title, events, () => void undo(record.id), origin);
    return true;
  } catch (err) {
    fail(err);
    return false;
  }
}

/** The check button on a task: done now, or ask the minutes first. */
export function check(task: Task, origin?: Element | null): void {
  if (asksForTime(task)) ui.completing = task.id;
  else void complete(task, {}, origin);
}

export async function toggleBoost(task: Task): Promise<void> {
  try {
    if (task.isBoostedThisWeek) {
      await habitual.unboost(task.id);
      ui.notify(t('boost.removed'), 'info');
    } else {
      await habitual.boost(task.id);
      ui.notify(t('boost.applied', { count: habitual.profile.weeklyBoosts.remaining }), 'success');
    }
  } catch (err) {
    fail(err);
  }
}

export { fail };
