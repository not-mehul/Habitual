// ============================================================
// The built-in timer (build guide §8.2.1): one stopwatch at a time,
// worked out from timestamps so it survives the phone sleeping and the
// app being closed, and the live figures its two display modes show.
// ============================================================

import {
  computeXP,
  DURATION_CAP_MINUTES,
  durationXP,
  maxSpeedBonus,
  MIN_TARGET_MINUTES,
  PAR_HINT_RUNS,
  parSeconds,
} from './progression';
import type { ActiveTimer, HabitualDoc, Task } from './types';

/** t_elapsed: the paused segments plus the running one; a clock set backwards counts as no time (§12.2). */
export function elapsedSeconds(timer: ActiveTimer, now: Date): number {
  const running = timer.state === 'RUNNING' ? Math.max(0, (now.getTime() - Date.parse(timer.startedAtTimestamp)) / 1000) : 0;
  return Math.floor(timer.accumulatedSeconds + running);
}

export function startTimer(taskId: string, now: Date, quickPicked = false): ActiveTimer {
  return { taskId, state: 'RUNNING', startedAtTimestamp: now.toISOString(), accumulatedSeconds: 0, ...(quickPicked ? { quickPicked } : {}) };
}

export function pauseTimer(timer: ActiveTimer, now: Date): ActiveTimer {
  if (timer.state === 'PAUSED') return timer;
  return { ...timer, state: 'PAUSED', accumulatedSeconds: elapsedSeconds(timer, now), startedAtTimestamp: now.toISOString() };
}

export function resumeTimer(timer: ActiveTimer, now: Date): ActiveTimer {
  if (timer.state === 'RUNNING') return timer;
  return { ...timer, state: 'RUNNING', startedAtTimestamp: now.toISOString() };
}

export type TimerReading =
  | {
      kind: 'duration';
      seconds: number;
      /** Duration XP so far, capped at 180 minutes. */
      timeXP: number;
      capped: boolean;
    }
  | {
      kind: 'speed';
      seconds: number;
      parSeconds: number;
      /** Seconds left before par; negative in overtime. */
      remaining: number;
      overtime: boolean;
      /** The Speed Bonus if finished now, and its most. */
      bonus: number;
      maxBonus: number;
      /** Under the minimum timer guardrail: too soon for any bonus yet. */
      tooSoon: boolean;
    };

/** What the timer shows for this task right now. */
export function readTimer(task: Task, seconds: number, boosted: boolean, boss: boolean): TimerReading {
  const cfg = task.timeXPConfig;
  if (cfg.enabled && cfg.mode === 'SPEED_BONUS' && cfg.targetMinutes !== null) {
    const par = parSeconds(cfg.targetMinutes);
    const xp = computeXP({ effortTier: task.effortTier, timeMode: 'SPEED_BONUS', durationSeconds: seconds, timerUsed: true, targetMinutes: cfg.targetMinutes, boosted, boss });
    return {
      kind: 'speed',
      seconds,
      parSeconds: par,
      remaining: par - seconds,
      overtime: seconds >= par,
      // Before the multiplier: the meter shows the bonus itself.
      bonus: xp.timeXP,
      maxBonus: maxSpeedBonus(task.effortTier),
      tooSoon: xp.tooFastForSpeedBonus,
    };
  }
  return { kind: 'duration', seconds, timeXP: durationXP(seconds), capped: seconds / 60 >= DURATION_CAP_MINUTES };
}

/**
 * After three back-to-back runs at the speed cap, a tighter par to offer:
 * the average of those runs, rounded up to a whole minute (never under two).
 */
export function parSuggestion(doc: HabitualDoc, task: Task): number | null {
  const cfg = task.timeXPConfig;
  if (!cfg.enabled || cfg.mode !== 'SPEED_BONUS' || cfg.targetMinutes === null || cfg.consecutiveMaxSpeedRuns < PAR_HINT_RUNS) return null;
  const runs = doc.completions.filter((r) => r.taskId === task.id && !r.isUndone && r.timerUsed && r.hitMaxSpeedCap).slice(-PAR_HINT_RUNS);
  if (runs.length < PAR_HINT_RUNS) return null;
  const average = runs.reduce((sum, r) => sum + r.durationSecondsLogged, 0) / runs.length;
  const minutes = Math.max(MIN_TARGET_MINUTES, Math.ceil(average / 60));
  return minutes < cfg.targetMinutes ? minutes : null;
}

/** "1:05:09", "12:04" */
export function clock(seconds: number): string {
  const s = Math.abs(Math.floor(seconds));
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const sec = String(s % 60).padStart(2, '0');
  return h ? `${h}:${String(m).padStart(2, '0')}:${sec}` : `${m}:${sec}`;
}
