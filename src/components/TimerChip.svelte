<script lang="ts">
  // The running timer (style.md §8.19), pinned under the tabs on every
  // screen while it runs. The label opens the full timer.
  import { isBossTask } from '../domain/boss';
  import { clock, elapsedSeconds, readTimer } from '../domain/timer';
  import { t } from '../i18n';
  import { finishTimer, stopTimer } from '../lib/actions';
  import { ticking } from '../lib/clock.svelte';
  import { habitual } from '../state/habitual.svelte';
  import { ui } from '../state/ui.svelte';
  import Icon from './ui/Icon.svelte';

  const timer = $derived(habitual.activeTimer);
  const task = $derived(timer ? habitual.task(timer.taskId) : undefined);
  const seconds = $derived(timer ? elapsedSeconds(timer, ticking()) : 0);
  const reading = $derived(task ? readTimer(task, seconds, task.isBoostedThisWeek, isBossTask(habitual.doc, task.id)) : null);
</script>

{#if timer && task && reading}
  <div class="timer-chip app-timer" class:is-paused={timer.state === 'PAUSED'} role="timer" aria-live="off" id="timerChip">
    <button type="button" class="timer-chip-label timer-open" onclick={() => (ui.timerOpen = true)} aria-label={t('timer.open', { title: task.title })}>
      <span class="timer-task">{task.title}</span>
      <span>
        {#if reading.kind === 'speed'}{reading.overtime ? t('timer.overtime') : t('timer.parLeft', { time: clock(reading.remaining) })}
        {:else}{timer.state === 'PAUSED' ? t('timer.paused') : t('timer.timing')}{/if}
      </span>
    </button>
    <span class="timer-chip-time">{clock(seconds)}</span>
    {#if timer.state === 'RUNNING'}
      <button type="button" class="btn-icon" aria-label={t('timer.pause')} onclick={() => void habitual.pauseTimer()}><Icon name="pause" /></button>
    {:else}
      <button type="button" class="btn-icon" aria-label={t('timer.resume')} onclick={() => void habitual.resumeTimer()}><Icon name="play" /></button>
    {/if}
    <button type="button" class="btn-icon" aria-label={t('timer.finish')} onclick={() => void finishTimer()}><Icon name="check" /></button>
    <button type="button" class="btn-icon" aria-label={t('timer.stop')} onclick={() => void stopTimer(seconds)}><Icon name="x" /></button>
  </div>
{/if}
