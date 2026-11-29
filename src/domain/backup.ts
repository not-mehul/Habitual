// ============================================================
// The portable save file (build guide §12.1). One UTF-8 JSON envelope:
//
//   { appName: "Habitual", schemaVersion, exportedAt, deviceId,
//     checksumSHA256, summary, payload }
//
// The checksum is the SHA-256 of JSON.stringify(payload): compact, in the
// order written, so reading the file back and stringifying its payload
// gives the same bytes. Reading checks the app, the checksum and the
// schema version (older files are migrated; newer ones are refused, as
// this version would lose what it doesn't know), and returns a document
// ready to preview and swap in.
//
// Settings that describe this phone (the backup folder and its record,
// and the device id) are never in the file, and a restore keeps this
// phone's.
// ============================================================

import { SCHEMA_VERSION, migrate } from './doc';
import { profileLevel, rankName } from './progression';
import type { HabitualDoc, Settings } from './types';

export const BACKUP_FILE = 'habitual-backup.json';
export const APP_NAME = 'Habitual';

export interface BackupSummary {
  profileLevel: number;
  milestoneRank: string;
  totalProfileXP: number;
  currentStreak: number;
  skillCount: number;
  completionCount: number;
  achievementsUnlocked: number;
}

/** What a restore would bring in, for the preview. */
export interface ReadBackup {
  doc: HabitualDoc;
  summary: BackupSummary;
  exportedAt: string | null;
  deviceId: string | null;
  schemaVersion: number;
  /** A bare habitual.json (no envelope, so no checksum to check). */
  bare: boolean;
}

export type BackupProblem = 'not-json' | 'not-habitual' | 'checksum' | 'newer' | 'unreadable';

export class BackupError extends Error {
  constructor(readonly problem: BackupProblem) {
    super(problem);
  }
}

/** Device settings: they stay with the phone. */
const DEVICE_KEYS = ['backupFolder', 'lastBackupAt', 'backupFailedAt', 'deviceId'] as const satisfies readonly (keyof Settings)[];

export function summarize(doc: HabitualDoc): BackupSummary {
  const level = profileLevel(doc.profile.totalProfileXP);
  return {
    profileLevel: level,
    milestoneRank: rankName(level),
    totalProfileXP: doc.profile.totalProfileXP,
    currentStreak: doc.profile.currentStreak,
    skillCount: doc.skills.filter((s) => !s.isArchived).length,
    completionCount: doc.completions.filter((r) => !r.isUndone).length,
    achievementsUnlocked: Object.keys(doc.achievements).length,
  };
}

function payloadOf(doc: HabitualDoc) {
  const settings: Partial<Settings> = { ...doc.settings };
  for (const key of DEVICE_KEYS) delete settings[key];
  return {
    userProfile: doc.profile,
    skills: doc.skills,
    tasks: doc.tasks,
    activeTimer: doc.activeTimer,
    bossProjectState: doc.bossProjectState,
    bossProjectHistory: doc.bossProjectHistory,
    completionRecords: doc.completions,
    dailySummaries: doc.dailySummaries,
    achievements: doc.achievements,
    settings,
  };
}

export async function sha256(text: string): Promise<string> {
  const digest = await globalThis.crypto.subtle.digest('SHA-256', new TextEncoder().encode(text));
  return [...new Uint8Array(digest)].map((b) => b.toString(16).padStart(2, '0')).join('');
}

/** The backup file's text. */
export async function buildBackup(doc: HabitualDoc, now: Date): Promise<string> {
  const payload = payloadOf(doc);
  const envelope = {
    appName: APP_NAME,
    schemaVersion: SCHEMA_VERSION,
    exportedAt: now.toISOString(),
    deviceId: doc.settings.deviceId,
    checksumSHA256: await sha256(JSON.stringify(payload)),
    summary: summarize(doc),
    payload,
  };
  return JSON.stringify(envelope, null, 2);
}

const pad = (n: number) => String(n).padStart(2, '0');

/** habitual-backup-YYYYMMDD-HHMM.json, for a copy saved or shared by hand. */
export function exportName(now: Date): string {
  return `habitual-backup-${now.getFullYear()}${pad(now.getMonth() + 1)}${pad(now.getDate())}-${pad(now.getHours())}${pad(now.getMinutes())}.json`;
}

type Raw = Record<string, unknown>;
const isObj = (v: unknown): v is Raw => !!v && typeof v === 'object' && !Array.isArray(v);

/** Reads a backup file's text into a document to preview. Throws BackupError. */
export async function readBackup(text: string): Promise<ReadBackup> {
  let raw: unknown;
  try {
    raw = JSON.parse(text);
  } catch {
    throw new BackupError('not-json');
  }
  if (!isObj(raw)) throw new BackupError('not-habitual');

  // A bare document (habitual.json, or one set aside as unreadable).
  if (!('appName' in raw) && 'profile' in raw && Array.isArray(raw.skills)) {
    const version = typeof raw.schemaVersion === 'number' ? raw.schemaVersion : 1;
    if (version > SCHEMA_VERSION) throw new BackupError('newer');
    let doc: HabitualDoc;
    try {
      doc = migrate(raw);
    } catch {
      throw new BackupError('unreadable');
    }
    return { doc, summary: summarize(doc), exportedAt: null, deviceId: null, schemaVersion: version, bare: true };
  }

  if (raw.appName !== APP_NAME || !isObj(raw.payload)) throw new BackupError('not-habitual');
  const version = typeof raw.schemaVersion === 'number' ? raw.schemaVersion : 0;
  if (version > SCHEMA_VERSION) throw new BackupError('newer');
  if (typeof raw.checksumSHA256 !== 'string' || (await sha256(JSON.stringify(raw.payload))) !== raw.checksumSHA256.toLowerCase()) {
    throw new BackupError('checksum');
  }
  const p = raw.payload;
  let doc: HabitualDoc;
  try {
    // Sequential migrations live in migrate(): it brings any older shape up to this version.
    doc = migrate({
      schemaVersion: version,
      profile: p.userProfile,
      skills: p.skills,
      tasks: p.tasks,
      activeTimer: p.activeTimer,
      bossProjectState: p.bossProjectState,
      bossProjectHistory: p.bossProjectHistory,
      completions: p.completionRecords,
      dailySummaries: p.dailySummaries,
      achievements: p.achievements,
      settings: p.settings,
    });
  } catch {
    throw new BackupError('unreadable');
  }
  return {
    doc,
    summary: summarize(doc),
    exportedAt: typeof raw.exportedAt === 'string' ? raw.exportedAt : null,
    deviceId: typeof raw.deviceId === 'string' ? raw.deviceId : null,
    schemaVersion: version,
    bare: false,
  };
}

/** The document a restore swaps in: the backup's, with this phone's device settings. */
export function restoreInto(current: HabitualDoc, incoming: HabitualDoc): HabitualDoc {
  const settings = { ...incoming.settings };
  for (const key of DEVICE_KEYS) (settings as Record<string, unknown>)[key] = current.settings[key];
  return { ...incoming, settings: { ...settings, onboarded: true } };
}
