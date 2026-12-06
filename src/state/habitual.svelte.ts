// ============================================================
// App state. Owns the Habitual document. Every change runs through the
// rules engine (src/domain/engine.ts) against the latest saved document,
// after settling any days that have ended, and is written to disk before
// it becomes visible, so the screen never shows what wasn't saved.
// ============================================================

import { loadDoc, saveDoc } from '../data/doc-store';
import { emptyDoc } from '../domain/doc';
import { mergeInto, restoreInto } from '../domain/backup';
import * as engine from '../domain/engine';
import type { EngineEvent, Result } from '../domain/engine';
import { profileLevel, skillLevel } from '../domain/progression';
import { isDue } from '../domain/schedule';
import type { CompletionRecord, HabitualDoc, Settings, Skill, Task } from '../domain/types';
import type { LocalDate } from '../domain/dates';

type Listener = (events: EngineEvent[]) => void;

/** How often the clock is checked for a new day while the app is open. */
const TICK_MS = 30_000;

class HabitualState {
  doc = $state.raw<HabitualDoc>(emptyDoc());
  status = $state<'loading' | 'ready' | 'failed'>('loading');
  /** Where an unreadable document was moved on launch, so it can be recovered. Empty normally. */
  setAside = $state.raw<string[]>([]);
  /** The time, refreshed every tick, so "today" moves at midnight. */
  now = $state(new Date());

  profile = $derived(this.doc.profile);
  settings = $derived(this.doc.settings);
  /** Today in the ledger's calendar: the phone's date, never a day already settled (§12.2). */
  today = $derived(engine.ledgerToday(this.doc, this.now));
  /** The phone's clock is more than a day behind what Habitual last saw: everything waits. */
  clockBehind = $derived(engine.clockBehind(this.doc, this.now));
  level = $derived(profileLevel(this.doc.profile.totalProfileXP));
  skills = $derived(this.doc.skills.filter((s) => !s.isArchived));
  archivedSkills = $derived(this.doc.skills.filter((s) => s.isArchived));
  tasks = $derived(this.doc.tasks.filter((t) => !t.isArchived && !this.skillArchived(t.skillId)));
  todaysRecords = $derived(this.doc.completions.filter((r) => r.localDate === this.today && !r.isUndone));
  todayXP = $derived(this.todaysRecords.reduce((sum, r) => sum + r.totalXPAwarded, 0));
  streak = $derived(this.doc.profile.currentStreak + (this.todayXP >= this.doc.profile.activeDailyXPGoal ? 1 : 0));
  dueCount = $derived(this.tasks.filter((t) => isDue(t, this.today)).length);
  activeTimer = $derived(this.doc.activeTimer);
  boss = $derived(this.doc.bossProjectState);
  bossTask = $derived(this.doc.bossProjectState.status === 'ACTIVE' ? this.doc.tasks.find((t) => t.id === this.doc.bossProjectState.activeTaskId) : undefined);

  private skillMap = $derived(new Map(this.doc.skills.map((s) => [s.id, s])));
  private queue: Promise<unknown> = Promise.resolve();
  private listeners = new Set<Listener>();
  private anyListeners = new Set<Listener>();
  private savedListeners = new Set<(doc: HabitualDoc) => void>();
  private timer: ReturnType<typeof setInterval> | undefined;

  async init(): Promise<void> {
    try {
      const loaded = await loadDoc();
      if (loaded.doc) this.doc = loaded.doc;
      this.setAside = loaded.setAside;
      this.status = 'ready';
    } catch (err) {
      console.error('Storage failed to initialise:', err);
      this.status = 'failed';
    }
  }

  /** Settles the days since the app was last open, then keeps watching for midnight. */
  start(): Promise<void> {
    clearInterval(this.timer);
    this.timer = setInterval(() => void this.tick(), TICK_MS);
    return this.tick();
  }

  /** On a tick, on resume: refresh the clock and settle any day that ended. */
  async tick(): Promise<void> {
    this.now = new Date();
    if (this.status !== 'ready' || !this.settings.onboarded) return;
    await this.run((doc) => ({ doc, events: [], value: undefined })).catch(() => undefined);
  }

  skill(id: string): Skill | undefined {
    return this.skillMap.get(id);
  }

  task(id: string): Task | undefined {
    return this.doc.tasks.find((t) => t.id === id);
  }

  skillArchived(id: string): boolean {
    return this.skillMap.get(id)?.isArchived ?? true;
  }

  skillLevelOf(skill: Skill): number {
    return skillLevel(skill.totalSkillXP);
  }

  /** Called with the document after every saved change (the notification sync). */
  onSaved(listener: (doc: HabitualDoc) => void): () => void {
    this.savedListeners.add(listener);
    return () => this.savedListeners.delete(listener);
  }

  /** Called with the events of every change, said or not: for the reveal of a new rank or badge. */
  onAnyEvents(listener: Listener): () => void {
    this.anyListeners.add(listener);
    return () => this.anyListeners.delete(listener);
  }

  /** Called with the events of every saved change, for toasts and celebrations. */
  onEvents(listener: Listener): () => void {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  }

  /**
   * Applies one engine change to the latest committed document, one at a
   * time. Days that ended are settled first, so the change always lands
   * on today.
   */
  private run<T>(change: (doc: HabitualDoc, now: Date) => Result<T>): Promise<T> {
    return this.runWithEvents(change, false).then((r) => r.value);
  }

  /** As run, but hands the events back instead of announcing them (the caller says them itself). */
  private runWithEvents<T>(
    change: (doc: HabitualDoc, now: Date) => Result<T>,
    quiet = true,
    /** Runs before today is settled: for changes that belong to earlier moments. */
    early?: (doc: HabitualDoc, now: Date) => Result,
  ): Promise<{ value: T; events: EngineEvent[] }> {
    const go = this.queue
      .catch(() => undefined)
      .then(async () => {
        if (this.status !== 'ready') throw new Error('Storage is unavailable.');
        const now = new Date();
        this.now = now;
        const previous = this.doc;
        const before = early && previous.settings.onboarded ? early(previous, now) : { doc: previous, events: [] };
        const reconciled = previous.settings.onboarded ? engine.reconcile(before.doc, now, Math.random) : { doc: previous, events: [] };
        const settled = { doc: reconciled.doc, events: [...before.events, ...reconciled.events] };
        const changed = change(settled.doc, now);
        // Feats earned by the change (or by the days just settled) unlock with it.
        const feats = previous.settings.onboarded ? engine.settleAchievements(changed.doc, now) : { doc: changed.doc, events: [] };
        const result = { ...changed, doc: feats.doc, events: [...changed.events, ...feats.events] };
        if (result.doc !== previous) {
          await saveDoc(result.doc);
          this.doc = result.doc;
          for (const listener of this.savedListeners) listener(result.doc);
        }
        const events = [...settled.events, ...result.events];
        if (events.length && !quiet) for (const listener of this.listeners) listener(events);
        if (events.length) for (const listener of this.anyListeners) listener(events);
        return { value: result.value, events };
      });
    this.queue = go;
    return go;
  }

  /** Counts the tasks ticked off on the widget, each at the moment of its tick. Resolves to the records made. */
  applyOutsideTicks(ticks: readonly engine.OutsideTick[]) {
    let records: CompletionRecord[] = [];
    return this.runWithEvents(
      (doc) => ({ doc, events: [], value: undefined }),
      true,
      (doc, now) => {
        const r = engine.applyOutsideTicks(doc, ticks, now, Math.random);
        records = r.value;
        return { ...r, value: undefined };
      },
    ).then(({ events }) => ({ records, events }));
  }

  /** Completes a task; the events come back with the record, for the completion toast. */
  complete(taskId: string, options: engine.CompleteOptions = {}) {
    return this.runWithEvents((doc, now) => engine.completeTask(doc, taskId, options, now)).then(({ value, events }) => ({ ...value, events }));
  }

  // The built-in timer.
  startTimer(taskId: string, replace = false, quickPicked = false) {
    return this.run((doc, now) => engine.startTaskTimer(doc, taskId, now, replace, quickPicked));
  }

  pauseTimer() {
    return this.run((doc, now) => engine.pauseTaskTimer(doc, now));
  }

  resumeTimer() {
    return this.run((doc, now) => engine.resumeTaskTimer(doc, now));
  }

  cancelTimer() {
    return this.run((doc) => engine.cancelTaskTimer(doc));
  }

  /** Completes the timed task with the timer's seconds; the events come back with the record. */
  finishTimer() {
    return this.runWithEvents((doc, now) => engine.finishTaskTimer(doc, now)).then(({ value, events }) => ({ ...value, events }));
  }

  tightenPar(taskId: string, minutes: number) {
    return this.run((doc) => engine.tightenPar(doc, taskId, minutes));
  }

  rerollBoss() {
    return this.run((doc, now) => engine.rerollBossProject(doc, now, Math.random));
  }

  undo(recordId: string) {
    return this.run((doc, now) => engine.undoCompletion(doc, recordId, now));
  }

  boost(taskId: string) {
    return this.run((doc, now) => engine.applyBoost(doc, taskId, now));
  }

  pin(taskId: string, pinned: boolean) {
    return this.run((doc) => engine.setTaskPinned(doc, taskId, pinned));
  }

  /** Lets a due recurring task go this time; resolves to the date it was due, for Undo. */
  skip(taskId: string) {
    return this.run((doc, now) => engine.skipTask(doc, taskId, now));
  }

  /** Moves a task's due date; resolves to the date it had. */
  moveDue(taskId: string, date: LocalDate) {
    return this.run((doc) => engine.moveDueDate(doc, taskId, date));
  }

  unboost(taskId: string) {
    return this.run((doc, now) => engine.removeBoost(doc, taskId, now));
  }

  setGoal(goal: number) {
    return this.run((doc, now) => engine.setDailyGoal(doc, goal, now));
  }

  startVacation(startDate: string, days: number) {
    return this.run((doc, now) => engine.startVacation(doc, startDate, days, now));
  }

  endVacation() {
    return this.run((doc, now) => engine.endVacation(doc, now));
  }

  equipTitle(id: string | null) {
    return this.run((doc, now) => engine.equipTitle(doc, id, now));
  }

  createSkill(input: engine.SkillInput) {
    return this.run((doc, now) => engine.createSkill(doc, input, now));
  }

  updateSkill(id: string, patch: Partial<engine.SkillInput>) {
    return this.run((doc, now) => engine.updateSkill(doc, id, patch, now));
  }

  archiveSkill(id: string, archived: boolean) {
    return this.run((doc, now) => engine.setSkillArchived(doc, id, archived, now));
  }

  createTask(input: engine.TaskInput) {
    return this.run((doc, now) => engine.createTask(doc, input, now));
  }

  updateTask(id: string, input: engine.TaskInput) {
    return this.run((doc, now) => engine.updateTask(doc, id, input, now));
  }

  archiveTask(id: string, archived: boolean) {
    return this.run((doc, now) => engine.setTaskArchived(doc, id, archived, now));
  }

  toggleSubTask(taskId: string, subTaskId: string) {
    return this.run((doc) => engine.toggleSubTask(doc, taskId, subTaskId));
  }

  addFromCatalog(keys: readonly string[]) {
    return this.run((doc, now) => engine.addFromCatalog(doc, keys, now));
  }

  /** The end of the first-run flow: the chosen starter tasks and goal, then the first day begins. */
  finishOnboarding(keys: readonly string[], goal: number) {
    return this.run((doc, now) => {
      let next = engine.reconcile(doc, now).doc;
      next = engine.addFromCatalog(next, keys, now).doc;
      next = engine.setDailyGoal(next, goal, now).doc;
      next = { ...next, settings: { ...next.settings, onboarded: true } };
      return { doc: next, events: [], value: undefined };
    });
  }

  /** Notes a backup made, to the folder (which resets its schedule) or as a copy; each counts for Safe & Sound. */
  backedUp(at: string, toFolder: boolean) {
    return this.run((doc) => ({
      doc: {
        ...doc,
        settings: toFolder ? { ...doc.settings, lastBackupAt: at, backupFailedAt: null } : doc.settings,
        profile: { ...doc.profile, stats: { ...doc.profile.stats, backupsExported: doc.profile.stats.backupsExported + 1 } },
      },
      events: [],
      value: undefined,
    }));
  }

  /**
   * Swaps in a restored document (build guide §12.1 step 5): this phone's
   * device settings stay, then its days are settled as on any launch.
   */
  replaceWith(incoming: HabitualDoc) {
    return this.run((doc, now) => engine.reconcile(restoreInto(doc, incoming), now, Math.random));
  }

  /** Adds what only a backup has (style.md §8.27), keeping this phone's copy of the rest. */
  mergeWith(incoming: HabitualDoc) {
    return this.run((doc, now) => engine.reconcile(mergeInto(doc, incoming), now, Math.random));
  }

  updateSettings(patch: Partial<Settings>) {
    return this.run((doc) => ({ doc: { ...doc, settings: { ...doc.settings, ...patch } }, events: [], value: undefined }));
  }
}

export const habitual = new HabitualState();
