<script lang="ts">
  // The Restore Preview (build guide §12.1 step 4): the backup beside what
  // is on this phone, and nothing replaced until the person says so.
  import { summarize, type ReadBackup } from '../domain/backup';
  import { longDate, n, t, timeOfDay } from '../i18n';
  import { habitual } from '../state/habitual.svelte';
  import Modal from './ui/Modal.svelte';

  let { read, onconfirm, oncancel }: { read: ReadBackup; onconfirm: () => void; oncancel: () => void } = $props();
  const here = $derived(summarize(habitual.doc));
  const theirs = $derived(read.summary);
  const rows = $derived([
    { key: t('profile.level', { level: '' }).trim(), here: `${here.profileLevel} · ${here.milestoneRank}`, theirs: `${theirs.profileLevel} · ${theirs.milestoneRank}` },
    { key: t('preview.xp'), here: n(here.totalProfileXP), theirs: n(theirs.totalProfileXP) },
    { key: t('profile.streak'), here: String(here.currentStreak), theirs: String(theirs.currentStreak) },
    { key: t('skills.title'), here: String(here.skillCount), theirs: String(theirs.skillCount) },
    { key: t('preview.completions'), here: n(here.completionCount), theirs: n(theirs.completionCount) },
    { key: t('preview.badges'), here: String(here.achievementsUnlocked), theirs: String(theirs.achievementsUnlocked) },
  ]);
  const made = $derived(
    read.exportedAt
      ? t(read.deviceId === habitual.settings.deviceId ? 'preview.madeHere' : 'preview.madeElsewhere', {
          date: longDate(read.exportedAt.slice(0, 10)),
          time: timeOfDay(read.exportedAt),
        })
      : t('preview.bare'),
  );
</script>

<Modal title={t('preview.title')} eyebrow={t('preview.eyebrow')} closeLabel={t('action.close')} onclose={oncancel}>
  <p class="t-body-small" id="previewMade">{made}</p>
  <table class="preview-table" id="restorePreview">
    <thead>
      <tr><th scope="col"><span class="visually-hidden">{t('preview.what')}</span></th><th scope="col">{t('preview.here')}</th><th scope="col">{t('preview.backup')}</th></tr>
    </thead>
    <tbody>
      {#each rows as row (row.key)}
        <tr><th scope="row">{row.key}</th><td class="tabular">{row.here}</td><td class="tabular">{row.theirs}</td></tr>
      {/each}
    </tbody>
  </table>
  <p class="field-hint">{t('preview.warning')}</p>
  <div class="btn-row">
    <button type="button" class="btn btn-muted" onclick={oncancel}>{t('action.cancel')}</button>
    <button type="button" class="btn btn-danger" id="confirmRestore" onclick={onconfirm}>{t('preview.restore')}</button>
  </div>
</Modal>
