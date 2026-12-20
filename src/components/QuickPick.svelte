<script lang="ts">
  // Quick Pick (build guide §8.2.3): one task drawn from what is on screen,
  // leaning towards what is due and what needs polish. Pick again freely.
  import { quickPick } from '../domain/filters';
  import type { Task } from '../domain/types';
  import { t } from '../i18n';
  import { check, startTimer } from '../lib/actions';
  import { dueLabel, scheduleLabel, tierLabel } from '../lib/labels';
  import { habitual } from '../state/habitual.svelte';
  import Modal from './ui/Modal.svelte';
  import { play } from 'dusk-dawn/expressive';

  let { pool, onclose }: { pool: readonly Task[]; onclose: () => void } = $props();
  let picked = $state<Task | null>(null);
  const draw = () => (picked = quickPick(habitual.doc, pool, habitual.today, Math.random, picked?.id));
  let card = $state<HTMLElement>();
  // Another pick turns the card over to the new one.
  const again = () => {
    draw();
    play(card, 'flip');
  };
  $effect.pre(() => {
    if (!picked) draw();
  });
  const skill = $derived(picked ? habitual.skill(picked.skillId) : undefined);
</script>

<Modal title={t('pick.title')} eyebrow={t('pick.eyebrow', { count: pool.length })} closeLabel={t('action.close')} {onclose}>
  {#if picked}
    <div class="pick-card" id="quickPicked" bind:this={card}>
      <p class="t-card-title">{picked.title}</p>
      <p class="task-meta">
        {#if skill}<span>{skill.name}</span>{/if}
        <span>{tierLabel(picked.effortTier)}</span>
        <span>{picked.nextDueDate ? dueLabel(picked.nextDueDate, habitual.today) : scheduleLabel(picked)}</span>
      </p>
    </div>
    <div class="btn-row">
      <button type="button" class="btn btn-muted" id="pickAnother" disabled={pool.length < 2} onclick={again}>{t('pick.another')}</button>
      <button type="button" class="btn btn-secondary" onclick={() => (picked && void startTimer(picked, true), onclose())}>{t('timer.start')}</button>
    </div>
    <button type="button" class="btn btn-primary btn-block" id="pickDone" onclick={() => (picked && check(picked, null, true), onclose())}>{t('task.markDone')}</button>
  {:else}
    <p class="empty-match">{t('pick.none')}</p>
  {/if}
</Modal>
