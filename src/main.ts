// ============================================================
// Habitual — app entry point: loads the document, settles the days
// since it was last open, applies preferences and mounts the UI.
// ============================================================

import { App as CapacitorApp } from '@capacitor/app';
import { dismissOverlay, setFeel, startFeel, startIconMotion } from 'dusk-dawn';
import { mount } from 'svelte';
import App from './App.svelte';
import { t } from './i18n';
import { announce } from './lib/announce';
import { canSnooze } from './domain/engine';
import { check, snooze, startTimer } from './lib/actions';
import { listenForLinks } from './platform/incoming';
import { listenForReminders, notifyBossSpawned, syncNotifications, type ReminderAction } from './platform/notifications';
import { selectTick, successTick, tick } from './platform/haptics';
import { applyTheme } from './platform/theme';
import { haptics } from './state/haptics.svelte';
import { refreshWidgets, takeWidgetTicks } from './platform/widget';
import { habitual } from './state/habitual.svelte';
import { backup } from './state/backup.svelte';
import { ui, type ArtRef } from './state/ui.svelte';
import './styles/app.css';

/**
 * Counts the tasks ticked off on the Today widget while the app was away,
 * each at the moment of its tick, before the days since are settled.
 */
async function countWidgetTicks(): Promise<void> {
  const ticks = await takeWidgetTicks();
  if (!ticks.length || !habitual.settings.onboarded) return;
  const { records } = await habitual.applyOutsideTicks(ticks.map((x) => ({ taskId: x.taskId, at: new Date(x.at) })));
  if (!records.length) return;
  const xp = records.reduce((sum, r) => sum + r.totalXPAwarded, 0);
  ui.notify(t('widget.ticked', { count: records.length, title: records[0]!.taskTitleSnapshot, xp }), 'success');
}

let waking: Promise<void> | null = null;
/** On opening and coming back: the widget's ticks first, then the day. One at a time. */
function wake(): Promise<void> {
  waking ??= countWidgetTicks()
    .catch((err: unknown) => console.warn('Widget ticks failed:', err))
    .then(() => habitual.tick())
    .finally(() => (waking = null));
  return waking;
}

/** A task reminder's button, or a tap on it. Each happens in view, with Undo. */
function onReminder(action: ReminderAction, taskId: string): void {
  const task = habitual.task(taskId);
  if (!task || task.isArchived) return;
  ui.go('today');
  if (action === 'open') {
    ui.taskId = task.id;
  } else if (action === 'tomorrow') {
    if (canSnooze(task)) void snooze(task);
  } else if (action === 'start') {
    void startTimer(task);
  } else if (task.scheduleMode !== 'REPEATABLE_ANYTIME' && task.lastCompletedDate === habitual.today) {
    ui.notify(t('notify.alreadyDone', { title: task.title }), 'info');
  } else {
    check(task);
  }
}

/** A link from the widget, a shortcut or another app: each only opens a screen. */
function onLink(action: string, params: Record<string, string>): void {
  ui.go(action === 'profile' ? 'profile' : action === 'insights' ? 'insights' : 'today');
  if (action === 'task' && params.id && habitual.task(params.id)) ui.taskId = params.id;
  else if (action === 'pick') ui.picking = true;
  else if (action === 'new') ui.taskForm = { mode: 'create' };
}

async function start(): Promise<void> {
  await habitual.init();

  // Apply preferences before the first paint; App.svelte keeps them in sync afterwards.
  applyTheme(habitual.settings.theme);
  document.documentElement.lang = 'en';

  // Haptics (style.md §11.4): a tick on choices and on a task done, a buzz on
  // milestones, all off with the switch in Settings. Icons move when pressed (§11.5).
  setFeel({ driver: { select: selectTick, tick, success: successTick }, enabled: () => haptics.on });
  startFeel(document);
  startIconMotion(document);

  mount(App, { target: document.getElementById('app')! });
  // An unreadable document was moved aside and a new one started: say so.
  for (const file of habitual.setAside) ui.notify(t('storage.setAside', { file }), 'error');

  // What happened while the app was closed: a streak kept by a freeze, a new week of boosts.
  habitual.onEvents(announce);
  // Local notifications follow every change (build guide §9), a moment after it.
  let syncing: ReturnType<typeof setTimeout> | undefined;
  const sync = () => {
    clearTimeout(syncing);
    syncing = setTimeout(() => void syncNotifications(habitual.doc), 800);
  };
  habitual.onSaved(sync);
  // The home-screen widgets follow every change too.
  habitual.onSaved((doc) => void refreshWidgets(doc, new Date()));
  // A new rank, and every badge rarer than Bronze, is struck in its own card.
  habitual.onAnyEvents((events) => {
    const won = events.flatMap((e): ArtRef[] =>
      e.type === 'rankUp' ? [{ kind: 'rank', index: e.rank.index }] : e.type === 'achievement' && e.achievement.tier !== 'BRONZE' ? [{ kind: 'badge', id: e.achievement.id }] : [],
    );
    if (won.length) ui.reveals = [...ui.reveals, ...won];
  });
  habitual.onEvents((events) => {
    const spawned = events.find((e) => e.type === 'bossSpawned');
    if (spawned && habitual.settings.notificationToggles.bossAlerts) void notifyBossSpawned(habitual.task(spawned.taskId)?.title ?? '');
  });
  await countWidgetTicks().catch((err: unknown) => console.warn('Widget ticks failed:', err));
  await habitual.start();
  sync();
  void refreshWidgets(habitual.doc, new Date());
  // Back up on the chosen schedule: when the app opens and whenever it comes back.
  void backup.ifDue();

  // Android back: close overlays, then return to Today, then exit.
  void CapacitorApp.addListener('backButton', () => {
    if (dismissOverlay()) return;
    if (!ui.back()) void CapacitorApp.exitApp();
  });
  // Coming back after a while may cross midnight.
  void CapacitorApp.addListener('resume', () => {
    void wake().then(() => backup.ifDue());
    sync();
    void refreshWidgets(habitual.doc, new Date());
  });
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible') void wake();
  });
  // habitual:// links (style.md §14.1): `open` from the other apps, and the
  // screens this app's widgets and shortcuts open. None changes anything.
  void listenForLinks(onLink);
  // A task reminder's Done and Tomorrow buttons.
  void listenForReminders(onReminder);
}

void start();
