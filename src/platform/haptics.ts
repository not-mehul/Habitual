// A small tick under the thumb when a task is done (@capacitor/haptics);
// a fuller one when the moment is worth celebrating. Phones only: the web
// build stays still. A phone without a motor simply ignores it.

import { Capacitor } from '@capacitor/core';
import { Haptics, ImpactStyle, NotificationType } from '@capacitor/haptics';

export function tick(celebrate = false): void {
  if (!Capacitor.isNativePlatform()) return;
  const done = celebrate ? Haptics.notification({ type: NotificationType.Success }) : Haptics.impact({ style: ImpactStyle.Light });
  done.catch(() => undefined);
}
