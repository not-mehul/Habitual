// The folder backup with storage in memory and a fake folder, as Ledger tests its own.
import { beforeEach, describe, expect, it, vi } from 'vitest';

const disk = new Map<string, string>();

vi.mock('../../src/data/files', () => ({
  readText: async (p: string) => {
    const v = disk.get(p);
    if (v === undefined) throw new Error('File does not exist');
    return v;
  },
  writeText: async (p: string, t: string) => void disk.set(p, t),
  rename: async (a: string, b: string) => {
    disk.set(b, disk.get(a)!);
    disk.delete(a);
  },
  exists: async (p: string) => disk.has(p),
}));

import { buildBackup } from '../../src/domain/backup';
import { completeTask } from '../../src/domain/engine';
import { at, started } from './fixtures';

const b64 = (text: string) => Buffer.from(text, 'utf8').toString('base64');
const unb64 = (data: string) => Buffer.from(data, 'base64').toString('utf8');
type Read = { data?: string; modified?: number };

async function setUp(files: Record<string, string> = {}, folder = true) {
  const fx = started('2026-11-02');
  const doc = completeTask(fx.doc, fx.task.id, {}, at('2026-11-02', 10)).doc;
  disk.set('habitual.json', JSON.stringify({ ...doc, settings: { ...doc.settings, onboarded: true, backupFolder: folder ? { uri: 'content://x', name: 'Drive' } : null } }));
  vi.resetModules();
  const { habitual } = await import('../../src/state/habitual.svelte');
  await habitual.init();
  const written: Record<string, string> = {};
  const io = {
    pick: async () => ({ uri: 'content://y', name: 'Nextcloud' }),
    release: async () => undefined,
    read: async ({ file }: { file: string }): Promise<Read> => (files[file] ? { data: files[file], modified: 5 } : {}),
    write: async ({ file, data }: { file: string; data: string }) => {
      written[file] = data;
      files[file] = data;
      return { modified: 6 };
    },
  };
  const mod = await import('../../src/state/backup.svelte');
  return { habitual, io, written, backup: new mod.BackupState(io), mod };
}

beforeEach(() => disk.clear());

describe('backup to a folder', () => {
  it('writes habitual-backup.json, and counts it for Safe & Sound', async () => {
    const { habitual, backup, written } = await setUp();
    await backup.now();
    const file = JSON.parse(unb64(written['habitual-backup.json']!));
    expect(file).toMatchObject({ appName: 'Habitual', summary: { completionCount: 1 } });
    expect(habitual.settings.lastBackupAt).toEqual(expect.any(String));
    expect(habitual.profile.stats.backupsExported).toBe(1);
    expect(habitual.doc.achievements).toHaveProperty('cal_backup_1');
  });

  it('backs up when due, never before, and only with a folder', async () => {
    const { habitual, backup, written } = await setUp();
    await backup.ifDue();
    expect(written['habitual-backup.json']).toBeDefined();
    delete written['habitual-backup.json'];
    await backup.ifDue(); // daily, and it just ran
    expect(written['habitual-backup.json']).toBeUndefined();
    await habitual.updateSettings({ autoBackup: 'off', lastBackupAt: null });
    await backup.ifDue();
    expect(written['habitual-backup.json']).toBeUndefined();
    await habitual.updateSettings({ autoBackup: 'weekly' });
    await backup.stop();
    await backup.ifDue();
    expect(written['habitual-backup.json']).toBeUndefined();
    expect(habitual.settings.backupFolder).toBeNull();
  });

  it('never writes over another phone’s newer backup on its own', async () => {
    const other = started('2026-10-01').doc; // a different device id
    const files = { 'habitual-backup.json': b64(await buildBackup(other, new Date('2026-11-01T12:00:00Z'))) };
    const { backup, written, mod, habitual } = await setUp(files);
    await expect(backup.now()).rejects.toBeInstanceOf(mod.OtherPhoneBackup);
    expect(backup.conflict?.exportedAt).toBe('2026-11-01T12:00:00.000Z');
    expect(written['habitual-backup.json']).toBeUndefined();
    expect(habitual.settings.backupFailedAt).toBeNull(); // not a failure: a question
    await backup.ifDue(); // quietly waits
    expect(written['habitual-backup.json']).toBeUndefined();
    // On purpose, it does.
    await backup.now(true);
    expect(JSON.parse(unb64(written['habitual-backup.json']!)).deviceId).toBe(habitual.settings.deviceId);
    expect(backup.conflict).toBeNull();
  });

  it('remembers a failed backup until one succeeds, and ifDue never throws', async () => {
    const { habitual, backup, io } = await setUp();
    io.write = async () => {
      throw new Error('The folder is gone');
    };
    await expect(backup.now()).rejects.toThrow('gone');
    expect(habitual.settings.backupFailedAt).toEqual(expect.any(String));
    await expect(backup.ifDue()).resolves.toBeUndefined();
    io.write = async () => ({ modified: 7 });
    await backup.now();
    expect(habitual.settings.backupFailedAt).toBeNull();
  });

  it('restores from the folder, keeping a copy of what was here', async () => {
    const theirs = started('2026-10-01');
    const other = completeTask(theirs.doc, theirs.task.id, {}, at('2026-10-01', 9)).doc;
    const files = { 'habitual-backup.json': b64(await buildBackup({ ...other, settings: { ...other.settings, onboarded: true } }, new Date('2026-11-01T12:00:00Z'))) };
    const { habitual, backup, mod } = await setUp(files);
    const deviceId = habitual.settings.deviceId;
    const read = await backup.readFolder();
    expect(read!.summary.completionCount).toBe(1);
    // the restore lives in the module; point it at this BackupState's folder
    await mod.restore(read!, false);
    expect(habitual.doc.skills.map((s) => s.id)).toEqual(other.skills.map((s) => s.id));
    expect(habitual.settings.deviceId).toBe(deviceId);
    expect(habitual.settings.backupFolder).toEqual({ uri: 'content://x', name: 'Drive' });
    expect([...disk.keys()].some((k) => k.startsWith('habitual.before-restore-'))).toBe(true);
  });

  it('a new folder starts fresh', async () => {
    const { habitual, backup } = await setUp();
    await backup.now();
    expect(await backup.choose()).toBe(true);
    expect(habitual.settings.backupFolder).toEqual({ uri: 'content://y', name: 'Nextcloud' });
    expect(habitual.settings.lastBackupAt).toBeNull();
  });
});
