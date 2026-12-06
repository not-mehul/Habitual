import { describe, expect, it } from 'vitest';
import { BackupError, buildBackup, exportName, mergeInto, readBackup, restoreInto, sha256, summarize } from '../../src/domain/backup';
import { completeTask, createSkill, createTask } from '../../src/domain/engine';
import { at, started, taskInput } from './fixtures';

function withProgress() {
  const fx = started('2026-11-02');
  let doc = completeTask(fx.doc, fx.task.id, {}, at('2026-11-02', 10)).doc;
  doc = { ...doc, settings: { ...doc.settings, onboarded: true, backupFolder: { uri: 'content://drive', name: 'Drive' }, lastBackupAt: '2026-11-01T00:00:00Z' } };
  return doc;
}

const problem = async (text: string) => {
  try {
    await readBackup(text);
    return null;
  } catch (err) {
    return err instanceof BackupError ? err.problem : 'other';
  }
};

describe('the save file (§12.1)', () => {
  it('writes the envelope, and reads it back to the same document', async () => {
    const doc = withProgress();
    const text = await buildBackup(doc, new Date('2026-11-28T21:49:00Z'));
    const file = JSON.parse(text);
    expect(file).toMatchObject({ appName: 'Habitual', schemaVersion: 1, exportedAt: '2026-11-28T21:49:00.000Z', deviceId: doc.settings.deviceId });
    expect(file.summary).toEqual({ profileLevel: 1, milestoneRank: 'Fresh Slate', totalProfileXP: 15, currentStreak: 0, skillCount: 1, completionCount: 1, achievementsUnlocked: 0 });
    expect(Object.keys(file.payload)).toEqual(['userProfile', 'skills', 'tasks', 'activeTimer', 'bossProjectState', 'bossProjectHistory', 'completionRecords', 'dailySummaries', 'achievements', 'settings']);
    expect(file.checksumSHA256).toBe(await sha256(JSON.stringify(file.payload)));
    // Device settings never leave the phone.
    expect(file.payload.settings).not.toHaveProperty('backupFolder');
    expect(file.payload.settings).not.toHaveProperty('deviceId');

    const read = await readBackup(text);
    expect(read).toMatchObject({ bare: false, schemaVersion: 1, deviceId: doc.settings.deviceId, summary: summarize(doc) });
    const { settings: a, ...restA } = read.doc;
    const { settings: b, ...restB } = doc;
    expect(restA).toEqual(restB);
    expect(a.theme).toBe(b.theme);
  });

  it('refuses what isn’t a whole, readable Habitual backup', async () => {
    const text = await buildBackup(withProgress(), new Date());
    expect(await problem('{ not json')).toBe('not-json');
    expect(await problem(JSON.stringify({ appName: 'Ledger', payload: {} }))).toBe('not-habitual');
    expect(await problem('[]')).toBe('not-habitual');
    // One XP changed in the payload, or the file cut short: the checksum catches it.
    const file = JSON.parse(text);
    const tampered = { ...file, payload: { ...file.payload, userProfile: { ...file.payload.userProfile, totalProfileXP: 9999 } } };
    expect(await problem(JSON.stringify(tampered))).toBe('checksum');
    expect(await problem(text.slice(0, text.length - 40))).toBe('not-json');
    // The summary is only a label: the preview counts from the payload itself.
    const relabelled = { ...file, summary: { ...file.summary, totalProfileXP: 9999 } };
    expect((await readBackup(JSON.stringify(relabelled))).summary.totalProfileXP).toBe(15);
    expect(await problem(JSON.stringify({ ...file, schemaVersion: 2 }))).toBe('newer');
    expect(await problem(JSON.stringify({ ...file, checksumSHA256: undefined }))).toBe('checksum');
  });

  it('reads a bare habitual.json too', async () => {
    const doc = withProgress();
    const read = await readBackup(JSON.stringify(doc));
    expect(read).toMatchObject({ bare: true, exportedAt: null, summary: { completionCount: 1 } });
  });

  it('keeps this phone’s device settings on restore', async () => {
    const here = withProgress();
    const there = started('2026-10-01').doc;
    const out = restoreInto(here, there);
    expect(out.settings).toMatchObject({ backupFolder: here.settings.backupFolder, deviceId: here.settings.deviceId, lastBackupAt: here.settings.lastBackupAt, onboarded: true });
    expect(out.skills).toEqual(there.skills);
  });

  it('names a copy by its date and time', () => {
    expect(exportName(new Date(2026, 10, 28, 21, 9))).toBe('habitual-backup-20261128-2109.json');
  });
});

describe('merging a backup (style.md §8.27)', () => {
  it('adds what only the backup has, keeps this phone\'s copy of the rest, and sums XP again', () => {
    const base = withProgress();
    // The backup: one more skill with a task done.
    const theirs = createSkill(base, { name: 'Garden', icon: 'leaf', freshnessWindowDays: 10 }, at('2026-11-03', 9));
    let backup = theirs.doc;
    const task = createTask(backup, taskInput(theirs.value.id, { title: 'Weed' }), at('2026-11-03', 9));
    backup = completeTask(task.doc, task.value.id, {}, at('2026-11-03', 10)).doc;
    backup = { ...backup, profile: { ...backup.profile, longestStreak: 9 } };
    // This phone: renamed its own task meanwhile.
    const here = { ...base, tasks: base.tasks.map((t) => ({ ...t, title: 'Counters' })) };

    const merged = mergeInto(here, backup);
    expect(merged.skills.map((s) => s.name)).toEqual(['Kitchen', 'Garden']);
    expect(merged.tasks.map((t) => t.title)).toEqual(['Counters', 'Weed']);
    expect(merged.completions).toHaveLength(2);
    expect(merged.profile.totalProfileXP).toBe(merged.completions.reduce((sum, r) => sum + r.totalXPAwarded, 0) + merged.profile.bonusXP);
    expect(merged.skills[1]!.totalSkillXP).toBe(merged.completions[1]!.totalXPAwarded);
    expect(merged.profile.longestStreak).toBe(9);
    // This phone's device settings stay.
    expect(merged.settings.backupFolder).toEqual(here.settings.backupFolder);
  });
});
