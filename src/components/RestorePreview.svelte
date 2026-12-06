<script lang="ts">
  // The Restore Preview (build guide §12.1 step 4, style.md §8.27): the
  // backup beside what is on this phone, then Merge or Replace. The table
  // and the choice are the package's; this fills in Habitual's rows.
  import { summarize, type ReadBackup } from '../domain/backup';
  import { longDate, n, t, timeOfDay } from '../i18n';
  import { habitual } from '../state/habitual.svelte';
  import { RestorePreview } from 'dusk-dawn';
  import Modal from './ui/Modal.svelte';

  let {
    read,
    busy = false,
    onconfirm,
    oncancel,
  }: { read: ReadBackup; busy?: boolean; onconfirm: (mode: 'merge' | 'replace') => void; oncancel: () => void } = $props();
  const here = $derived(summarize(habitual.doc));
  const theirs = $derived(read.summary);
  const rows = $derived([
    { label: t('profile.level', { level: '' }).trim(), here: `${here.profileLevel} · ${here.milestoneRank}`, backup: `${theirs.profileLevel} · ${theirs.milestoneRank}` },
    { label: t('preview.xp'), here: n(here.totalProfileXP), backup: n(theirs.totalProfileXP) },
    { label: t('profile.streak'), here: String(here.currentStreak), backup: String(theirs.currentStreak) },
    { label: t('skills.title'), here: String(here.skillCount), backup: String(theirs.skillCount) },
    { label: t('preview.completions'), here: n(here.completionCount), backup: n(theirs.completionCount) },
    { label: t('preview.badges'), here: String(here.achievementsUnlocked), backup: String(theirs.achievementsUnlocked) },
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
  <div id="restorePreview">
    <RestorePreview
      made={made}
      {rows}
      {busy}
      labels={{
        what: t('preview.what'),
        here: t('preview.here'),
        backup: t('preview.backup'),
        mode: t('preview.mode'),
        merge: t('preview.merge'),
        replace: t('preview.replace'),
        mergeHint: t('preview.mergeHint'),
        replaceHint: t('preview.replaceHint'),
        cancel: t('action.cancel'),
      }}
      {onconfirm}
      {oncancel}
    />
  </div>
</Modal>
