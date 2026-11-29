<script lang="ts">
  // The timer in full (build guide §8.2.1). Duration tasks count up with
  // their time XP; Beat the Clock counts down to par with the bonus still
  // on offer, then turns to a penalty-free overtime.
  import { isBossTask } from '../domain/boss';
  import { computeXP } from '../domain/progression';
  import { clock, elapsedSeconds, readTimer } from '../domain/timer';
  import { t } from '../i18n';
  import { finishTimer, stopTimer } from '../lib/actions';
  import { ticking } from '../lib/clock.svelte';
  import { timeModeLabel } from '../lib/labels';
  import { habitual } from '../state/habitual.svelte';
  import { ui } from '../state/ui.svelte';
  import Sheet from './ui/Sheet.svelte';

  const timer = $derived(habitual.activeTimer);
  const task = $derived(timer ? habitual.task(timer.taskId) : undefined);
  const boss = $derived(task ? isBossTask(habitual.doc, task.id) : false);
  const boosted = $derived(!!task?.isBoostedThisWeek && habitual.skill(task.skillId)?.rustStatus !== 'RUSTY');
  const seconds = $derived(timer ? elapsedSeconds(timer, ticking()) : 0);
  const reading = $derived(task ? readTimer(task, seconds, boosted, boss) : null);
  const total = $derived(
    task
      ? computeXP({
          effortTier: task.effortTier,
          timeMode: task.timeXPConfig.enabled ? task.timeXPConfig.mode : null,
          durationSeconds: seconds,
          timerUsed: true,
          targetMinutes: task.timeXPConfig.targetMinutes,
          boosted,
          boss,
        }).total
      : 0,
  );
  const close = () => (ui.timerOpen = false);
  // The timer ended elsewhere (finished from its chip, or the task archived): nothing to show.
  $effect(() => {
    if (!timer) close();
  });
</script>

{#if timer && task && reading}
  <Sheet title={task.title} onclose={close}>
    <p class="eyebrow">{boss ? t('boss.eyebrow') : timeModeLabel(task.timeXPConfig.enabled ? task.timeXPConfig.mode : null)}</p>
    <p class="timer-big tabular" class:is-paused={timer.state === 'PAUSED'} class:is-over={reading.kind === 'speed' && reading.overtime} id="timerClock">
      {clock(reading.kind === 'speed' && !reading.overtime ? reading.remaining : seconds)}
    </p>
    {#if reading.kind === 'speed'}
      <p class="t-hint timer-line">
        {#if reading.overtime}{t('timer.overtimeLine', { time: clock(-reading.remaining) })}
        {:else}{t('timer.parLine', { par: clock(reading.parSeconds), elapsed: clock(seconds) })}{/if}
      </p>
      <div class="field">
        <span class="t-field-label">{t('timer.bonus')}</span>
        <div class="meter" role="meter" aria-label={t('timer.bonus')} aria-valuemin={0} aria-valuemax={reading.maxBonus} aria-valuenow={reading.bonus}>
          <div class="meter-fill" class:is-complete={reading.bonus === reading.maxBonus} style:width="{(reading.bonus / reading.maxBonus) * 100}%"></div>
        </div>
        <p class="field-hint">
          {reading.tooSoon ? t('timer.tooSoon') : reading.overtime ? t('timer.noPenalty') : t('timer.bonusNow', { xp: reading.bonus, max: reading.maxBonus })}
        </p>
      </div>
    {:else}
      <p class="t-hint timer-line">{reading.capped ? t('timer.capped') : t('timer.timeXP', { xp: reading.timeXP })}</p>
    {/if}
    <p class="complete-preview"><span class="t-verdict tabular" id="timerXP">+{total}</span><span class="t-data-small">{t('timer.ifNow')}</span></p>

    <div class="btn-row">
      {#if timer.state === 'RUNNING'}
        <button type="button" class="btn btn-secondary" id="pauseTimer" onclick={() => void habitual.pauseTimer()}>{t('timer.pause')}</button>
      {:else}
        <button type="button" class="btn btn-secondary" id="resumeTimer" onclick={() => void habitual.resumeTimer()}>{t('timer.resume')}</button>
      {/if}
      <button type="button" class="btn btn-primary" id="finishTimer" onclick={() => void finishTimer()}>{t('timer.finish')}</button>
    </div>
    <div class="btn-row">
      <button type="button" class="btn btn-muted" id="stopTimer" onclick={() => void stopTimer(seconds)}>{t('timer.stop')}</button>
    </div>
  </Sheet>
{/if}
