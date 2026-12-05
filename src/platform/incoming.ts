// ============================================================
// habitual:// links from the other Dusk & Dawn apps (style.md §14.1).
// Habitual answers `open` only, which brings it to the front. Anything
// else falls back to `open`, as every app's links do.
// ============================================================

import { App } from '@capacitor/app';
import { Capacitor } from '@capacitor/core';
import { parseLink } from './links';

export async function listenForLinks(open: (action: string) => void): Promise<void> {
  if (!Capacitor.isNativePlatform()) return;
  const handle = (url: string | undefined) => {
    const link = url ? parseLink(url, 'habitual') : null;
    if (link) open(link.action);
  };
  await App.addListener('appUrlOpen', ({ url }) => handle(url));
  handle((await App.getLaunchUrl())?.url);
}
