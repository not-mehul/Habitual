<script lang="ts">
  // Completing a duration task: how long did it take? The minutes are
  // credited at 2 XP each, up to three hours (build guide §3.1).
  import { computeXP, DURATION_CAP_MINUTES } from '../domain/progression';
  import { t } from '../i18n';
  import { complete } from '../lib/actions';
  import { habitual } from '../state/habitual.svelte';
  import { ui } from '../state/ui.svelte';
  import Sheet from './ui/Sheet.svelte';
  import Stepper from './ui/Stepper.svelte';

  let { taskId }: { taskId: string } = $props();
  const task = $derived(habitual.task(taskId));
  const skill = $derived(task ? habitual.skill(task.skillId) : undefined);
  // Starts from the task's estimate.
  let minutes = $state(10);
  $effect.pre(() => {
    const estimate = habitual.task(taskId)?.timeXPConfig.estimatedMinutes;
    if (estimate) minutes = Math.min(DURATION_CAP_MINUTES, estimate);
  });
  const preview = $derived(
    task
      ? computeXP({
          effortTier: task.effortTier,
          timeMode: task.timeXPConfig.mode,
          durationSeconds: minutes * 60,
          timerUsed: false,
          targetMinutes: null,
          boosted: task.isBoostedThisWeek && skill?.rustStatus !== 'RUSTY',
          boss: false,
        })
      : null,
  );
  const close = () => (ui.completing = null);
</script>

{#if task && preview}
  <Sheet title={t('complete.title')} onclose={close}>
    <p class="t-card-title">{task.title}</p>
    <div class="field">
      <span class="t-field-label" id="minutesLabel">{t('complete.minutes')}</span>
      <Stepper id="minutesStepper" value={minutes} min={1} max={DURATION_CAP_MINUTES} step={5} label={t('complete.minutes')} unit=" min" onchange={(v) => (minutes = v)} />
      <p class="field-hint">{t('complete.minutesHint')}</p>
    </div>
    <p class="complete-preview">
      <span class="t-verdict tabular" id="xpPreview">+{preview.total}</span>
      <span class="t-data-small">
        {#if preview.baseXP}{t('complete.base', { xp: preview.baseXP })} + {/if}{t('complete.time', { xp: preview.timeXP })}{#if preview.multiplier > 1} × {preview.multiplier}{/if}
      </span>
    </p>
    <div class="btn-row">
      <button type="button" class="btn btn-muted" onclick={close}>{t('action.cancel')}</button>
      <button
        type="button"
        class="btn btn-primary"
        id="confirmComplete"
        onclick={async () => {
          if (await complete(task, { durationSeconds: minutes * 60, quickPicked: ui.completingQuick })) close();
        }}>{t('task.markDone')}</button
      >
    </div>
  </Sheet>
{/if}
