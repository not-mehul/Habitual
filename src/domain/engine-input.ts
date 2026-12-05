// Cleaning a task's reminder times, shared by the engine and the
// document reader.

/** The most reminders a task can have on its day. */
export const MAX_REMINDERS = 3;

const HHMM = /^([01]\d|2[0-3]):[0-5]\d$/;

/** Valid HH:MM times, each once, in order, at most MAX_REMINDERS. */
export function cleanReminders(times: readonly unknown[]): string[] {
  return [...new Set(times.filter((x): x is string => typeof x === 'string' && HHMM.test(x)))].sort().slice(0, MAX_REMINDERS);
}
