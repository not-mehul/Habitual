// ============================================================
// The NotificationSyncService (build guide §9): on every change, cancel
// what Habitual has pending and schedule the plan from
// src/domain/notifications.ts. Android only; the web build has none.
// Alarms are inexact, so Android never opens its "Alarms & reminders"
// screen to ask; a nudge a few minutes late does no harm.
// ============================================================

import { Capacitor } from '@capacitor/core';
import { LocalNotifications } from '@capacitor/local-notifications';
import { planNotifications, type PlannedNotification } from '../domain/notifications';
import type { HabitualDoc } from '../domain/types';
import { t } from '../i18n';

const CHANNEL = 'habitual';

export type Permission = 'granted' | 'denied' | 'prompt' | 'unavailable';

export async function permission(): Promise<Permission> {
  if (!Capacitor.isNativePlatform()) return 'unavailable';
  const { display } = await LocalNotifications.checkPermissions();
  return display === 'granted' ? 'granted' : display === 'denied' ? 'denied' : 'prompt';
}

export async function askPermission(): Promise<Permission> {
  if (!Capacitor.isNativePlatform()) return 'unavailable';
  const { display } = await LocalNotifications.requestPermissions();
  return display === 'granted' ? 'granted' : display === 'denied' ? 'denied' : 'prompt';
}

function words(n: PlannedNotification): { title: string; body: string } {
  switch (n.kind) {
    case 'dailyNudge':
      return { title: t('notify.nudgeTitle'), body: t('notify.nudgeBody', { xp: n.count ?? 0 }) };
    case 'comeBack':
      return { title: t('notify.comeBackTitle', { count: n.count ?? 0 }), body: t((n.count ?? 0) >= 7 ? 'notify.comeBackLongBody' : 'notify.comeBackBody') };
    case 'rustWarning':
      return { title: t('notify.rustTitle', { skill: n.subject }), body: t('notify.rustBody', { count: n.count ?? 0 }) };
    case 'taskReminder':
      return { title: n.subject, body: t('notify.taskBody') };
    case 'bossExpiring':
      return { title: t('notify.bossExpiringTitle'), body: t('notify.bossExpiringBody', { title: n.subject }) };
  }
}

let channelMade = false;
async function channel(): Promise<void> {
  if (channelMade) return;
  await LocalNotifications.createChannel({ id: CHANNEL, name: t('notify.channel'), description: t('notify.channelHint'), importance: 3 }).catch(() => undefined);
  channelMade = true;
}

let queue: Promise<void> = Promise.resolve();

/** Replaces everything pending with the plan for this document. Never throws. */
export function syncNotifications(doc: HabitualDoc, now = new Date()): Promise<void> {
  queue = queue
    .catch(() => undefined)
    .then(async () => {
      if ((await permission()) !== 'granted') return;
      await channel();
      const pending = await LocalNotifications.getPending();
      if (pending.notifications.length) await LocalNotifications.cancel({ notifications: pending.notifications.map((n) => ({ id: n.id })) });
      const plan = planNotifications(doc, now);
      if (!plan.length) return;
      await LocalNotifications.schedule({
        notifications: plan.map((n) => ({
          id: n.id,
          ...words(n),
          channelId: CHANNEL,
          schedule: { at: n.at, allowWhileIdle: true },
          isExactNotification: false,
        })),
      });
    })
    .catch((err: unknown) => console.warn('Notification sync failed:', err));
  return queue;
}

/** The Boss spawn alert (§9.4), sent the moment it spawns. */
export async function notifyBossSpawned(title: string): Promise<void> {
  if ((await permission()) !== 'granted') return;
  await channel();
  await LocalNotifications.schedule({
    notifications: [
      {
        id: Date.now() % 2_000_000_000,
        title: t('notify.bossSpawnTitle'),
        body: t('notify.bossSpawnBody', { title }),
        channelId: CHANNEL,
        schedule: { at: new Date(Date.now() + 1000), allowWhileIdle: true },
        isExactNotification: false,
      },
    ],
  }).catch(() => undefined);
}
