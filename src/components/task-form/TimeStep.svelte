<script lang="ts">
  import { Stepper } from 'dusk-dawn';
  // Step 4: whether time counts, and how.
  import { maxSpeedBonus } from '../../domain/progression';
  import type { TimeXPMode } from '../../domain/types';
  import { t, type MessageKey } from '../../i18n';
  import type { TaskDraft } from './draft.svelte';

  let { draft }: { draft: TaskDraft } = $props();
  const TIMES: { id: TimeXPMode | 'NONE'; key: MessageKey; hint: MessageKey }[] = [
    { id: 'NONE', key: 'time.none', hint: 'time.noneHint' },
    { id: 'DURATION_ADDITIVE', key: 'time.additive', hint: 'time.additiveHint' },
    { id: 'DURATION_ONLY', key: 'time.only', hint: 'time.onlyHint' },
    { id: 'SPEED_BONUS', key: 'time.speed', hint: 'time.speedHint' },
  ];
</script>

<div class="choice-grid" role="radiogroup" aria-label={t('task.timeXP')}>
  {#each TIMES as m (m.id)}
    <button type="button" class="choice-card" role="radio" aria-checked={draft.timeMode === m.id} data-time={m.id} onclick={() => (draft.timeMode = m.id)}>
      <span class="choice-card-title">{t(m.key)}</span>
      <span class="choice-card-text">{t(m.hint)}</span>
    </button>
  {/each}
</div>
{#if draft.timeMode === 'DURATION_ADDITIVE' || draft.timeMode === 'DURATION_ONLY'}
  <div class="field">
    <span class="t-field-label">{t('form.estimate')}</span>
    <Stepper value={draft.estimate} min={1} max={180} step={5} label={t('form.estimate')} unit="min" onchange={(v) => (draft.estimate = v)} />
    <p class="field-hint">{t('form.estimateHint')}</p>
  </div>
{:else if draft.timeMode === 'SPEED_BONUS'}
  <div class="field">
    <span class="t-field-label">{t('form.par')}</span>
    <Stepper value={draft.target} min={2} max={180} label={t('form.par')} unit="min" onchange={(v) => (draft.target = v)} />
    <p class="field-hint">{t('form.parHint', { xp: maxSpeedBonus(draft.tier) })}</p>
  </div>
{/if}
