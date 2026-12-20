<script lang="ts">
  // Today's check-in (src/domain/checkin.ts): the morning plan, a word on
  // progress, the evening's last call, or a welcome back. It names the one
  // task that best closes the day's gap and offers to do it now. "Later"
  // hides it for the rest of the day, unless the day turns late: a last
  // call is a new check-in.
  import { checkIn, type CheckInKind } from '../domain/checkin';
  import type { IconName } from '../domain/icons';
  import { t } from '../i18n';
  import { check, startTimer } from '../lib/actions';
  import { checkInWords, minutesText } from '../lib/checkinWords';
  import { panel } from '../lib/motion';
  import { habitual } from '../state/habitual.svelte';
  import { ui } from '../state/ui.svelte';
  import Icon from './ui/Icon.svelte';

  const ICON: Record<CheckInKind, IconName> = { morning: 'sunrise', progress: 'zap', lastCall: 'flame', comeBack: 'leaf' };

  const c = $derived(checkIn(habitual.doc, habitual.today, habitual.now));
  const hidden = $derived(!!c && habitual.settings.checkInHidden === `${habitual.today}:${c.kind}`);
  const words = $derived(c ? checkInWords(c, habitual.settings.dayEndsAt) : null);
  const s = $derived(c?.suggestion ?? null);
  let doneButton = $state<HTMLButtonElement>();

  async function later() {
    if (!c) return;
    await habitual.updateSettings({ checkInHidden: `${habitual.today}:${c.kind}` });
    ui.notify(t('checkin.hidden'), 'info');
  }
</script>

{#if c && words && !hidden}
  <section class="panel checkin-card is-{c.kind}" id="checkIn" data-kind={c.kind} aria-labelledby="checkInTitle" in:panel out:panel={{ out: true }}>
    <div class="checkin-head">
      <span class="skill-icon checkin-icon" aria-hidden="true"><Icon name={ICON[c.kind]} size={20} /></span>
      <div class="checkin-text">
        <p class="eyebrow">{words.eyebrow}</p>
        <h2 class="t-card-title" id="checkInTitle">{words.title}</h2>
        {#if words.body}<p class="t-body-small checkin-body" id="checkInBody">{words.body}</p>{/if}
      </div>
      <button type="button" class="btn-icon" id="checkInLater" aria-label={t('checkin.laterLabel')} title={t('checkin.later')} onclick={() => void later()}>
        <Icon name="x" size={18} />
      </button>
    </div>
    {#if s}
      <button type="button" class="checkin-task dd-pressable" id="checkInTask" onclick={() => (ui.taskId = s.task.id)}>
        <span class="checkin-task-text">
          <span class="t-field-label">{words.pick}</span>
          <span class="task-title">{s.task.title}</span>
          <span class="task-meta">{t('checkin.task', { minutes: minutesText(s.minutes), taskXP: s.xp })}</span>
        </span>
        <Icon name="chevronRight" class="settings-row-chevron" />
      </button>
      <div class="btn-row checkin-actions">
        <button type="button" class="btn btn-secondary" id="checkInStart" onclick={() => void startTimer(s.task)}>{t('checkin.start')}</button>
        <button type="button" class="btn btn-primary" id="checkInDone" bind:this={doneButton} onclick={() => check(s.task, doneButton)}>{t('checkin.done')}</button>
      </div>
    {/if}
  </section>
{/if}
