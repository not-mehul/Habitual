// ============================================================
// Every completion as CSV (not in the guide), for a spreadsheet: one row
// each, oldest first, undone ones left out. Plain values, in English
// column names; the app's own backup stays the JSON one.
// ============================================================

import type { HabitualDoc } from './types';

export const CSV_COLUMNS = ['date', 'time', 'task', 'skill', 'effort', 'schedule', 'minutes', 'timer', 'xp', 'boosted', 'boss', 'quick_pick'] as const;

/** A field quoted when it holds a comma, quote or line break; a leading =, +, - or @ is escaped so a spreadsheet never runs it. */
export function csvField(value: string | number | boolean): string {
  let s = String(value);
  if (/^[=+\-@\t\r]/.test(s)) s = `'${s}`;
  return /[",\r\n]/.test(s) ? `"${s.replaceAll('"', '""')}"` : s;
}

export function completionsCsv(doc: HabitualDoc): string {
  const skills = new Map(doc.skills.map((s) => [s.id, s.name]));
  const pad = (n: number) => String(n).padStart(2, '0');
  const rows = doc.completions
    .filter((r) => !r.isUndone)
    .sort((a, b) => a.completedAtTimestamp.localeCompare(b.completedAtTimestamp))
    .map((r) => {
      const at = new Date(r.completedAtTimestamp);
      return [
        r.localDate,
        `${pad(at.getHours())}:${pad(at.getMinutes())}`,
        r.taskTitleSnapshot,
        skills.get(r.skillId) ?? '',
        r.effortTierSnapshot.toLowerCase(),
        r.scheduleModeSnapshot.toLowerCase().replaceAll('_', ' '),
        Math.round(r.durationSecondsLogged / 60),
        r.timerUsed,
        r.totalXPAwarded,
        r.wasBoosted,
        r.wasBossProject,
        r.wasQuickPicked,
      ]
        .map(csvField)
        .join(',');
    });
  return [CSV_COLUMNS.join(','), ...rows].join('\r\n') + '\r\n';
}
