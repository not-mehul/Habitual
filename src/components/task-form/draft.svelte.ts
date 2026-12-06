// The answers of the task form while it is open: one task being made or
// edited, and what it becomes (a TaskInput) when saved.

import { newId } from '../../domain/doc';
import type { TaskInput } from '../../domain/engine';
import type { EffortTier, FixedRule, ScheduleMode, SubTask, Task, TimeXPMode } from '../../domain/types';
import type { MessageKey } from '../../i18n';
import { habitual } from '../../state/habitual.svelte';

export const STEPS = ['what', 'effort', 'schedule', 'time', 'details'] as const;
export type Step = (typeof STEPS)[number];
export const STEP_TITLE: Record<Step, MessageKey> = {
  what: 'form.whatQ',
  effort: 'form.effortQ',
  schedule: 'form.scheduleQ',
  time: 'form.timeQ',
  details: 'form.detailsQ',
};

const ANSWERS = [
  'title', 'skillId', 'tier', 'mode', 'fixedKind', 'weekdays', 'weeksInterval', 'weeksDay', 'monthDay',
  'monthInterval', 'rollingDays', 'startDate', 'timeMode', 'estimate', 'target', 'notes', 'subTasks', 'newSub', 'reminders',
] as const;
export type DraftAnswers = Pick<TaskDraft, (typeof ANSWERS)[number]>;

export class TaskDraft {
  /** The day the form opened, under the "Day ends at" setting. */
  readonly today = habitual.today;
  title: string;
  skillId: string;
  tier: EffortTier;
  mode: ScheduleMode;
  fixedKind: FixedRule['kind'];
  weekdays: number[];
  weeksInterval: number;
  weeksDay: number;
  monthDay: number;
  monthInterval: number;
  rollingDays: number;
  startDate: string | null;
  timeMode: TimeXPMode | 'NONE';
  estimate: number;
  target: number;
  notes: string;
  subTasks: SubTask[];
  newSub = $state('');
  reminders: string[];

  private readonly editing: Task | undefined;

  constructor(editing: Task | undefined, skillId: string) {
    this.editing = editing;
    const er = editing?.scheduleRule;
    const et = editing?.timeXPConfig;
    this.title = $state(editing?.title ?? '');
    this.skillId = $state(editing?.skillId ?? skillId);
    this.tier = $state(editing?.effortTier ?? 'EASY');
    this.mode = $state(editing?.scheduleMode ?? 'ROLLING');
    this.fixedKind = $state(er && er.kind !== 'rolling' ? er.kind : 'weekdays');
    this.weekdays = $state(er?.kind === 'weekdays' ? [...er.days] : [6]);
    this.weeksInterval = $state(er?.kind === 'weeks' ? er.interval : 2);
    this.weeksDay = $state(er?.kind === 'weeks' ? er.day : 6);
    this.monthDay = $state(er?.kind === 'monthly' ? er.day : 1);
    this.monthInterval = $state(er?.kind === 'monthly' ? er.interval : 1);
    this.rollingDays = $state(er?.kind === 'rolling' ? er.days : 7);
    this.startDate = $state(editing && (editing.scheduleMode === 'ROLLING' || editing.scheduleMode === 'ONE_OFF') ? editing.nextDueDate : null);
    this.timeMode = $state(et?.enabled ? et.mode : 'NONE');
    this.estimate = $state(et?.estimatedMinutes ?? 15);
    this.target = $state(et?.targetMinutes ?? 10);
    this.notes = $state(editing?.notes ?? '');
    this.subTasks = $state(editing ? editing.subTasks.map((s) => ({ ...s })) : []);
    this.reminders = $state(editing ? [...editing.reminderTimes] : []);
  }

  /** The answers as plain data: to tell whether anything was typed, and to bring them back after Undo. */
  snapshot(): DraftAnswers {
    const out = {} as Record<string, unknown>;
    for (const key of ANSWERS) out[key] = $state.snapshot(this[key]);
    return out as DraftAnswers;
  }

  /** Puts back answers a snapshot kept. */
  restore(answers: DraftAnswers): void {
    Object.assign(this, answers);
  }

  /** Adds a reminder, an hour after the last (9:00 for the first). */
  addReminder(): void {
    const last = this.reminders.at(-1);
    const hour = last ? Math.min(23, Number(last.slice(0, 2)) + 1) : 9;
    this.reminders = [...this.reminders, `${String(hour).padStart(2, '0')}:${last ? last.slice(3) : '00'}`];
  }

  get daysChosen(): boolean {
    return this.mode !== 'FIXED' || this.fixedKind !== 'weekdays' || this.weekdays.length > 0;
  }

  get valid(): boolean {
    return this.title.trim().length > 0 && !!this.skillId && this.daysChosen;
  }

  stepValid(step: Step): boolean {
    return step === 'what' ? this.title.trim().length > 0 && !!this.skillId : step === 'schedule' ? this.daysChosen : true;
  }

  toggleDay(day: number): void {
    this.weekdays = this.weekdays.includes(day) ? this.weekdays.filter((x) => x !== day) : [...this.weekdays, day];
  }

  addSub(): void {
    const text = this.newSub.trim();
    if (!text) return;
    this.subTasks = [...this.subTasks, { id: newId(), title: text, isCompleted: false }];
    this.newSub = '';
  }

  /** Moves a step from one place to another (the buttons, the grip, or ↑ ↓ on the grip). */
  moveSub(from: number, to: number): void {
    if (from === to || to < 0 || to >= this.subTasks.length) return;
    const next = [...this.subTasks];
    const [moved] = next.splice(from, 1);
    next.splice(to, 0, moved!);
    this.subTasks = next;
  }

  removeSub(id: string): void {
    this.subTasks = this.subTasks.filter((s) => s.id !== id);
  }

  input(): TaskInput {
    const er = this.editing?.scheduleRule;
    const et = this.editing?.timeXPConfig;
    const { mode, timeMode, today } = this;
    let scheduleRule: TaskInput['scheduleRule'] = null;
    if (mode === 'ROLLING') scheduleRule = { kind: 'rolling', days: this.rollingDays };
    if (mode === 'FIXED') {
      if (this.fixedKind === 'daily') scheduleRule = { kind: 'daily' };
      else if (this.fixedKind === 'weekdays') scheduleRule = { kind: 'weekdays', days: [...this.weekdays].sort() };
      else if (this.fixedKind === 'weeks') scheduleRule = { kind: 'weeks', interval: this.weeksInterval, day: this.weeksDay, anchor: er?.kind === 'weeks' ? er.anchor : today };
      else scheduleRule = { kind: 'monthly', day: this.monthDay, interval: this.monthInterval, anchor: er?.kind === 'monthly' && er.interval === this.monthInterval ? er.anchor : today };
    }
    return {
      skillId: this.skillId,
      title: this.title,
      notes: this.notes,
      effortTier: this.tier,
      timeXPConfig: {
        enabled: timeMode !== 'NONE',
        mode: timeMode === 'NONE' ? 'DURATION_ADDITIVE' : timeMode,
        estimatedMinutes: timeMode === 'NONE' ? (et?.estimatedMinutes ?? null) : timeMode === 'SPEED_BONUS' ? this.target : this.estimate,
        targetMinutes: timeMode === 'SPEED_BONUS' ? this.target : (et?.targetMinutes ?? null),
      },
      scheduleMode: mode,
      scheduleRule,
      startDate: mode === 'ROLLING' || mode === 'ONE_OFF' ? this.startDate : null,
      subTasks: this.subTasks,
      reminderTimes: this.reminders,
    };
  }
}
