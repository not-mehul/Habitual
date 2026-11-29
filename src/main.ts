// ============================================================
// Habitual — app entry point: loads the document, settles the days
// since it was last open, applies preferences and mounts the UI.
// ============================================================

import { App as CapacitorApp } from '@capacitor/app';
import { dismissOverlay } from 'dusk-dawn';
import { mount } from 'svelte';
import App from './App.svelte';
import { t } from './i18n';
import { announce } from './lib/announce';
import { listenForLinks } from './platform/incoming';
import { notifyBossSpawned, syncNotifications } from './platform/notifications';
import { applyTheme } from './platform/theme';
import { habitual } from './state/habitual.svelte';
import { backup } from './state/backup.svelte';
import { ui } from './state/ui.svelte';
import './styles/app.css';

async function start(): Promise<void> {
  await habitual.init();

  // Apply preferences before the first paint; App.svelte keeps them in sync afterwards.
  applyTheme(habitual.settings.theme);
  document.documentElement.lang = 'en';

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
  habitual.onEvents((events) => {
    const spawned = events.find((e) => e.type === 'bossSpawned');
    if (spawned && habitual.settings.notificationToggles.bossAlerts) void notifyBossSpawned(habitual.task(spawned.taskId)?.title ?? '');
  });
  await habitual.start();
  sync();
  // Back up on the chosen schedule: when the app opens and whenever it comes back.
  void backup.ifDue();

  // Android back: close overlays, then return to Today, then exit.
  void CapacitorApp.addListener('backButton', () => {
    if (dismissOverlay()) return;
    if (!ui.back()) void CapacitorApp.exitApp();
  });
  // Coming back after a while may cross midnight.
  void CapacitorApp.addListener('resume', () => {
    void habitual.tick().then(() => backup.ifDue());
    sync();
  });
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible') void habitual.tick();
  });
  // habitual:// links from the other apps (style.md §14.1): only `open`, for now.
  void listenForLinks(() => ui.go('today'));
}

void start();
