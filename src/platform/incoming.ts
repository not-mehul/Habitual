// ============================================================
// habitual:// links from the other Dusk & Dawn apps (style.md §14.1).
// Habitual answers `open`, which brings it to the front; anything else
// falls back to `open`, as every app's links do. Its own widget and
// shortcuts also send `profile`, `task?id=`, `pick`, `new` and
// `insights`, which only open a screen.
// ============================================================

import { App } from '@capacitor/app';
import { Capacitor } from '@capacitor/core';
import { parseLink } from './links';

export async function listenForLinks(open: (action: string, params: Record<string, string>) => void): Promise<void> {
  if (!Capacitor.isNativePlatform()) return;
  const handle = (url: string | undefined) => {
    const link = url ? parseLink(url, 'habitual') : null;
    if (link) open(link.action, link.params);
  };
  await App.addListener('appUrlOpen', ({ url }) => handle(url));
  handle((await App.getLaunchUrl())?.url);
}
