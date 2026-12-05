// ============================================================
// Saving a copy of the backup, or the CSV of completions, by hand: on the
// phone, written to the cache and handed to the share sheet (to Drive,
// email, Files), never kept; in the browser, a download.
// ============================================================

import { Capacitor } from '@capacitor/core';
import { Directory, Encoding, Filesystem } from '@capacitor/filesystem';
import { Share } from '@capacitor/share';

/** True once the copy was saved or sent; false if the share sheet was dismissed. */
export async function saveCopy(name: string, text: string, type = 'application/json'): Promise<boolean> {
  if (!Capacitor.isNativePlatform()) {
    const url = URL.createObjectURL(new Blob([text], { type }));
    const a = Object.assign(document.createElement('a'), { href: url, download: name });
    document.body.append(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 10_000);
    return true;
  }
  const { uri } = await Filesystem.writeFile({ path: name, data: text, directory: Directory.Cache, encoding: Encoding.UTF8 });
  try {
    await Share.share({ title: name, files: [uri] });
    return true;
  } catch {
    // Dismissed: nothing was sent.
    return false;
  }
}
