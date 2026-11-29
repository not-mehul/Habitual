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
            : code === 'boss-active'
              ? 'error.bossArchive'
              : code === 'no-reroll'
                ? 'error.noReroll'
                : code === 'clock-behind'
                  ? 'error.clockBehind'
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

export async function complete(task: Task, options: { durationSeconds?: number; quickPicked?: boolean } = {}, origin?: Element | null): Promise<boolean> {
  try {
    const { record, events } = await habitual.complete(task.id, options);
    announceCompletion(record.totalXPAwarded, task.title, events, () => void undo(record.id), origin);
    return true;
  } catch (err) {
    fail(err);
    return false;
  }
}

/** The check button on a task: done now, or ask the minutes first. A task on the timer finishes its timer. */
export function check(task: Task, origin?: Element | null, quickPicked = false): void {
  if (habitual.activeTimer?.taskId === task.id) {
    void finishTimer(origin);
  } else if (asksForTime(task)) {
    ui.completingQuick = quickPicked;
    ui.completing = task.id;
  } else {
    void complete(task, { quickPicked }, origin);
  }
}

/** Starts the timer on a task, asking first if it would stop another. */
export async function startTimer(task: Task, quickPicked = false): Promise<void> {
  const running = habitual.activeTimer;
  let replace = false;
  if (running && running.taskId !== task.id) {
    const other = habitual.task(running.taskId)?.title ?? '';
    replace = await ui.confirm({ title: t('timer.switchTitle'), message: t('timer.switchMessage', { title: other }), action: t('timer.switch') });
    if (!replace) return;
  }
  try {
    await habitual.startTimer(task.id, replace, quickPicked);
    ui.timerOpen = true;
  } catch (err) {
    fail(err);
  }
}

export async function finishTimer(origin?: Element | null): Promise<boolean> {
  const task = habitual.activeTimer && habitual.task(habitual.activeTimer.taskId);
  if (!task) return false;
  try {
    const { record, events } = await habitual.finishTimer();
    announceCompletion(record.totalXPAwarded, task.title, events, () => void undo(record.id), origin);
    ui.timerOpen = false;
    return true;
  } catch (err) {
    fail(err);
    return false;
  }
}

/** Stops the timer without completing; asks first once it has run a while. */
export async function stopTimer(seconds: number): Promise<void> {
  if (seconds >= 60) {
    const ok = await ui.confirm({ title: t('timer.stopTitle'), message: t('timer.stopMessage'), action: t('timer.stop'), danger: true });
    if (!ok) return;
  }
  try {
    await habitual.cancelTimer();
    ui.timerOpen = false;
  } catch (err) {
    fail(err);
  }
}

export async function reroll(): Promise<void> {
  try {
    await habitual.rerollBoss();
    const task = habitual.bossTask;
    ui.notify(t('boss.rerolled', { title: task?.title ?? '' }), 'info');
  } catch (err) {
    fail(err);
  }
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
