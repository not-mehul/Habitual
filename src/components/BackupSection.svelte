<script lang="ts">
  // Backup and restore (build guide §12.1), laid out as Ledger's: the
  // folder, how often, Back up now or Stop, and the status line; then a
  // copy to keep, and restoring from a file or the folder through a
  // preview that asks Merge or Replace before anything changes.
  import { WavyProgress, fitSegments } from 'dusk-dawn';
  import { BackupError, type ReadBackup } from '../domain/backup';
  import { completionsCsv } from '../domain/csv';
  import { saveCopy as saveFile } from '../platform/output';
  import type { BackupFrequency } from '../domain/types';
  import { relativeTime, t, type MessageKey } from '../i18n';
  import { backup, exportCopy, OtherPhoneBackup, readFile, restore } from '../state/backup.svelte';
  import { habitual } from '../state/habitual.svelte';
  import { ui } from '../state/ui.svelte';
  import Icon from './ui/Icon.svelte';
  import RestorePreview from './RestorePreview.svelte';

  const settings = $derived(habitual.settings);
  const native = $derived(backup.native);
  const EVERY: { value: BackupFrequency; key: MessageKey }[] = [
    { value: 'daily', key: 'backup.daily' },
    { value: 'weekly', key: 'backup.weekly' },
    { value: 'monthly', key: 'backup.monthly' },
    { value: 'off', key: 'backup.off' },
  ];

  // The backup's own status line: what just happened, else how the last backup went.
  let notice = $state<{ text: string; kind: 'ok' | 'err' } | null>(null);
  const standing = $derived.by(() => {
    if (!settings.backupFolder) return null;
    if (settings.backupFailedAt) return { text: t('backup.lastFailed', { when: relativeTime(settings.backupFailedAt) }), kind: 'err' as const };
    if (settings.lastBackupAt) return { text: t('backup.last', { when: relativeTime(settings.lastBackupAt) }), kind: 'ok' as const };
    return null;
  });
  const shownNotice = $derived(notice ?? standing);

  async function backUp(overwrite = false) {
    notice = { text: t('backup.working'), kind: 'ok' };
    try {
      await backup.now(overwrite);
      notice = { text: t('backup.done'), kind: 'ok' };
    } catch (err) {
      console.error('Backup failed:', err);
      notice = err instanceof OtherPhoneBackup ? null : { text: t('backup.failed'), kind: 'err' };
    }
  }

  async function choose() {
    try {
      if (await backup.choose()) await backUp();
    } catch (err) {
      console.error('Choosing a folder failed:', err);
      notice = { text: t('backup.failed'), kind: 'err' };
    }
  }

  async function stop() {
    await backup.stop();
    notice = null;
  }

  /** Every completion as CSV, for a spreadsheet. */
  async function exportCsv() {
    try {
      const name = `habitual-completions-${habitual.today}.csv`;
      if (await saveFile(name, completionsCsv(habitual.doc), 'text/csv')) ui.notify(t('csv.done', { name }), 'success');
    } catch (err) {
      console.error('Exporting the CSV failed:', err);
      ui.notify(t('csv.failed'), 'error');
    }
  }

  async function saveCopy() {
    try {
      const name = await exportCopy();
      if (name) ui.notify(t('backup.copied', { name }), 'success');
    } catch (err) {
      console.error('Saving a copy failed:', err);
      ui.notify(t('backup.copyFailed'), 'error');
    }
  }

  // Restoring: read, preview, then merge or replace on confirmation.
  let preview = $state.raw<{ read: ReadBackup; fromFolder: boolean } | null>(null);
  let reading = $state(false);
  let restoring = $state(false);
  const PROBLEM: Record<BackupError['problem'], MessageKey> = {
    'not-json': 'restore.notJson',
    'not-habitual': 'restore.notHabitual',
    checksum: 'restore.checksum',
    newer: 'restore.newer',
    unreadable: 'restore.unreadable',
  };
  function failed(err: unknown) {
    console.error('Reading a backup failed:', err);
    ui.notify(err instanceof BackupError ? t(PROBLEM[err.problem]) : t('restore.unreadable'), 'error');
  }
  async function pickFile(input: HTMLInputElement) {
    const file = input.files?.[0];
    input.value = '';
    if (!file) return;
    reading = true;
    try {
      preview = { read: await readFile(file), fromFolder: false };
    } catch (err) {
      failed(err);
    } finally {
      reading = false;
    }
  }
  async function fromFolder() {
    reading = true;
    try {
      const read = await backup.readFolder();
      if (read) preview = { read, fromFolder: true };
      else ui.notify(t('restore.folderEmpty'), 'error');
    } catch (err) {
      failed(err);
    } finally {
      reading = false;
    }
  }
  async function confirm(mode: 'merge' | 'replace') {
    if (!preview || restoring) return;
    const { read, fromFolder } = preview;
    restoring = true;
    try {
      await restore(read, fromFolder, mode);
      ui.notify(t(mode === 'merge' ? 'restore.merged' : 'restore.done'), 'success');
    } catch (err) {
      console.error('Restore failed:', err);
      ui.notify(t('restore.failed'), 'error');
    } finally {
      restoring = false;
      preview = null;
    }
  }
</script>

<h2 class="t-section-label">{t('backup.title')}</h2>
<div class="panel" id="backupSection">
  <p class="t-hint">{t('backup.hint')}</p>
  {#if native}
    <div class="settings-group">
      <div class="settings-row">
        <span class="settings-row-icon"><Icon name="folder" /></span>
        <span class="settings-row-text">
          <span class="settings-row-title">{t('backup.folder')}</span>
          <span class="settings-row-hint" id="backupFolder">{settings.backupFolder ? settings.backupFolder.name || '…' : t('backup.notChosen')}</span>
        </span>
        <button type="button" class="btn btn-muted" id="btnChooseFolder" disabled={backup.busy} onclick={choose}>
          {settings.backupFolder ? t('backup.change') : t('backup.choose')}
        </button>
      </div>
    </div>
  {:else}
    <p class="t-hint" id="backupFolder">{t('backup.androidOnly')}</p>
  {/if}

  <span class="t-field-label every-label" id="backupEveryLabel">{t('backup.every')}</span>
  <div class="segmented full" role="radiogroup" aria-labelledby="backupEveryLabel" use:fitSegments>
    {#each EVERY as opt (opt.value)}
      <button type="button" role="radio" aria-checked={settings.autoBackup === opt.value} data-every={opt.value} onclick={() => void habitual.updateSettings({ autoBackup: opt.value })}>
        {t(opt.key)}
      </button>
    {/each}
  </div>
  <p class="t-hint">{settings.autoBackup === 'off' ? t('backup.onlyNow') : t('backup.whenDue')}</p>

  {#if backup.conflict}
    <div class="notice is-error" role="alert" id="backupConflict">
      <Icon name="folder" />
      <span class="notice-text">
        <span class="notice-title">{t('backup.otherPhone')}</span>
        <span class="notice-detail">{backup.conflict.exportedAt ? t('backup.otherPhoneWhen', { when: relativeTime(backup.conflict.exportedAt) }) : t('backup.otherPhoneDetail')}</span>
      </span>
    </div>
    <div class="btn-row">
      <button type="button" class="btn btn-muted" onclick={() => void backUp(true)}>{t('backup.overwrite')}</button>
      <button type="button" class="btn btn-secondary" onclick={fromFolder}>{t('backup.restoreTheirs')}</button>
    </div>
  {/if}

  {#if settings.backupFolder}
    <div class="btn-row backup-actions">
      <button type="button" class="btn btn-muted" id="btnStopBackup" onclick={stop}>{t('backup.stop')}</button>
      <button type="button" class="btn btn-primary" id="btnBackupNow" disabled={backup.busy} onclick={() => void backUp()}>{t('backup.now')}</button>
    </div>
  {/if}
  <!-- Long work shows it is going, with words saying what (style.md §8.21). -->
  {#if backup.busy}<WavyProgress label={t('backup.working')} />{/if}
  <p class="t-hint backup-notice" class:is-warning={shownNotice?.kind === 'err'} id="backupNotice" role="status" aria-live="polite">{shownNotice?.text ?? ''}</p>
</div>

<h2 class="t-section-label">{t('settings.data')}</h2>
<div class="panel settings-group">
  {#each habitual.setAside as file (file)}
    <p class="t-hint is-warning" id="setAsideNotice">{t('storage.setAside', { file })}</p>
  {/each}
  <div class="settings-row">
    <span class="settings-row-icon"><Icon name="upload" /></span>
    <span class="settings-row-text">
      <span class="settings-row-title">{t('backup.copy')}</span>
      <span class="settings-row-hint">{t('backup.copyHint')}</span>
    </span>
    <button type="button" class="btn btn-muted" id="btnSaveCopy" onclick={saveCopy}>{t('backup.copyButton')}</button>
  </div>
  <div class="settings-row">
    <span class="settings-row-icon"><Icon name="list" /></span>
    <span class="settings-row-text">
      <span class="settings-row-title">{t('csv.title')}</span>
      <span class="settings-row-hint">{t('csv.hint')}</span>
    </span>
    <button type="button" class="btn btn-muted" id="btnExportCsv" disabled={!habitual.doc.completions.some((r) => !r.isUndone)} onclick={exportCsv}>{t('csv.button')}</button>
  </div>
  <div class="settings-row">
    <span class="settings-row-icon"><Icon name="history" /></span>
    <span class="settings-row-text">
      <span class="settings-row-title">{t('restore.title')}</span>
      <span class="settings-row-hint">{t('restore.hint')}</span>
    </span>
    <!-- The button is the file picker's label. -->
    <label class="btn btn-muted file-button" class:is-busy={reading}>
      {reading ? t('restore.working') : t('restore.button')}
      <input type="file" id="importFile" class="visually-hidden" accept=".json,application/json" disabled={reading} onchange={(e) => void pickFile(e.currentTarget)} />
    </label>
  </div>
  {#if settings.backupFolder}
    <div class="settings-row">
      <span class="settings-row-icon"><Icon name="folder" /></span>
      <span class="settings-row-text">
        <span class="settings-row-title">{t('restore.fromFolder')}</span>
        <span class="settings-row-hint">{t('restore.fromFolderHint')}</span>
      </span>
      <button type="button" class="btn btn-muted" id="btnRestoreFolder" disabled={reading} onclick={fromFolder}>{t('restore.button')}</button>
    </div>
  {/if}
  {#if reading || restoring}<WavyProgress label={t('restore.working')} />{/if}
  <div class="settings-row">
    <span class="settings-row-icon"><Icon name="shield" /></span>
    <span class="settings-row-text"><span class="settings-row-title">{t('settings.storage')}</span><span class="settings-row-hint">{t('settings.storageHint')}</span></span>
    <span class="settings-row-value">{t('settings.records', { count: habitual.doc.completions.filter((r) => !r.isUndone).length })}</span>
  </div>
</div>

{#if preview}
  <RestorePreview read={preview.read} busy={restoring} onconfirm={confirm} oncancel={() => !restoring && (preview = null)} />
{/if}
