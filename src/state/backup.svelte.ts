// ============================================================
// Backup (Android), as Ledger and BookShelf do it: one file,
// habitual-backup.json, in a folder the person picks, which Google Drive,
// Nextcloud or Syncthing keeps. It backs up when the app opens or comes
// back, if the last backup is older than the chosen frequency, and
// whenever Back up now is tapped. Nothing leaves the phone except through
// the app that keeps the folder.
//
// Unlike Ledger's, a Habitual backup doesn't merge phones: its streak,
// tokens and day-by-day reckoning belong to one phone (build guide §1).
// So a folder holding another phone's newer backup is never overwritten
// by an automatic backup; Settings offers to restore it here, or to back
// up over it on purpose.
// ============================================================

import { BACKUP_FILE, BackupError, buildBackup, exportName, readBackup, type ReadBackup } from '../domain/backup';
import { Capacitor } from '@capacitor/core';
import { base64ToBytes, bytesToBase64 } from '../lib/base64';
import { isBackupDue } from '../lib/schedule';
import { FolderSync, type SyncFolderIO } from '../platform/folder';
import { habitual } from './habitual.svelte';

/** The folder holds a newer backup made on another phone. */
export class OtherPhoneBackup extends Error {
  constructor(readonly exportedAt: string | null) {
    super('The folder holds another phone’s backup');
  }
}

/** The moment of a backup: a value, never reactive state. */
const moment = () => new Date(Date.now());
const decode = (data: string) => new TextDecoder().decode(base64ToBytes(data));
const encode = (text: string) => bytesToBase64(new TextEncoder().encode(text));

export class BackupState {
  busy = $state(false);
  /** Another phone's newer backup was found in the folder; cleared once handled. */
  conflict = $state<OtherPhoneBackup | null>(null);
  /** When the folder's file last changed, as this phone last saw it: an unchanged file isn't read again. */
  private seen: number | undefined;
  private running: Promise<void> | null = null;

  constructor(private readonly io: SyncFolderIO = FolderSync) {}

  /** Folder backups need the Android plugin; the web build has none. */
  get native(): boolean {
    return Capacitor.isNativePlatform();
  }

  get on(): boolean {
    return !!habitual.settings.backupFolder;
  }

  /** Writes the backup. One at a time; throws if it fails. `overwrite` backs up over another phone's file. */
  now(overwrite = false): Promise<void> {
    this.running ??= this.run(overwrite).finally(() => (this.running = null));
    return this.running;
  }

  /** On launch and on coming back: back up if a folder is chosen and one is due. Never throws. */
  async ifDue(): Promise<void> {
    const { backupFolder, autoBackup, lastBackupAt } = habitual.settings;
    if (!backupFolder || habitual.status !== 'ready' || !habitual.settings.onboarded || !isBackupDue(autoBackup, lastBackupAt)) return;
    await this.now().catch((err: unknown) => console.warn('Backup failed:', err));
  }

  private async run(overwrite: boolean): Promise<void> {
    const folder = habitual.settings.backupFolder;
    if (!folder) throw new Error('No backup folder chosen');
    if (habitual.status !== 'ready') throw new Error('Habitual is not open');
    this.busy = true;
    try {
      if (!overwrite) {
        // A file changed since this phone last wrote it may be another phone's.
        const theirs = await this.io.read({ uri: folder.uri, file: BACKUP_FILE, since: this.seen });
        if (theirs.data) {
          const other = await readBackup(decode(theirs.data)).catch(() => null);
          const last = habitual.settings.lastBackupAt;
          if (other?.deviceId && other.deviceId !== habitual.settings.deviceId && (!last || (other.exportedAt ?? '') > last)) {
            this.conflict = new OtherPhoneBackup(other.exportedAt);
            throw this.conflict;
          }
        }
      }
      const at = moment();
      const { modified } = await this.io.write({ uri: folder.uri, file: BACKUP_FILE, data: encode(await buildBackup(habitual.doc, at)) });
      this.seen = modified || undefined;
      this.conflict = null;
      await habitual.backedUp(at.toISOString(), true);
    } catch (err) {
      if (!(err instanceof OtherPhoneBackup)) await habitual.updateSettings({ backupFailedAt: moment().toISOString() }).catch(() => undefined);
      throw err;
    } finally {
      this.busy = false;
    }
  }

  /** Reads the folder's backup, to preview a restore. */
  async readFolder(): Promise<ReadBackup | null> {
    const folder = habitual.settings.backupFolder;
    if (!folder) return null;
    const file = await this.io.read({ uri: folder.uri, file: BACKUP_FILE });
    if (!file.data) return null;
    return readBackup(decode(file.data));
  }

  /** Opens the folder picker, then backs up straight away to the folder chosen. False if none was picked. */
  async choose(): Promise<boolean> {
    const picked = await this.io.pick();
    if (!picked.uri) return false;
    const old = habitual.settings.backupFolder;
    if (old && old.uri !== picked.uri) await this.io.release({ uri: old.uri }).catch(() => undefined);
    this.seen = undefined;
    this.conflict = null;
    await habitual.updateSettings({ backupFolder: { uri: picked.uri, name: picked.name ?? '' }, lastBackupAt: null, backupFailedAt: null });
    return true;
  }

  /** Stops backing up. The file stays in the folder. */
  async stop(): Promise<void> {
    const old = habitual.settings.backupFolder;
    this.seen = undefined;
    this.conflict = null;
    await habitual.updateSettings({ backupFolder: null, lastBackupAt: null, backupFailedAt: null });
    if (old) await this.io.release({ uri: old.uri }).catch(() => undefined);
  }
}

export const backup = new BackupState();

/** A copy to keep or send: the same file, dated, through the share sheet (or a download in the browser). */
export async function exportCopy(): Promise<string | null> {
  const at = moment();
  const name = exportName(at);
  const text = await buildBackup(habitual.doc, at);
  const { saveCopy } = await import('../platform/output');
  if (!(await saveCopy(name, text))) return null;
  await habitual.backedUp(at.toISOString(), false);
  return name;
}

/**
 * Restores a backup: what is on the phone now is kept first as
 * habitual.before-restore-<time>.json in the app's storage, then the
 * backup is swapped in. Restored from the folder, the folder then holds
 * this phone's copy, so the next backup goes ahead.
 */
export async function restore(read: ReadBackup, fromFolder: boolean, mode: 'merge' | 'replace' = 'replace'): Promise<void> {
  const { writeText } = await import('../data/files');
  await writeText(`habitual.before-restore-${moment().toISOString().replace(/[:.]/g, '-')}.json`, JSON.stringify(habitual.doc));
  await (mode === 'merge' ? habitual.mergeWith(read.doc) : habitual.replaceWith(read.doc));
  if (fromFolder && backup.on) await backup.now(true).catch((err: unknown) => console.warn('Backup after restore failed:', err));
}

/** Reads a file the person picked, to preview a restore. */
export async function readFile(file: File): Promise<ReadBackup> {
  if (file.size > 64 * 1024 * 1024) throw new BackupError('unreadable');
  return readBackup(await file.text());
}
