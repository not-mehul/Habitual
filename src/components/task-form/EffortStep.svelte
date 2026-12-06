<script lang="ts">
  // Step 2: Easy, Medium or Hard, and the XP each earns.
  import { BASE_XP } from '../../domain/progression';
  import type { EffortTier } from '../../domain/types';
  import { t, type MessageKey } from '../../i18n';
  import { TIERS, tierLabel } from '../../lib/labels';
  import type { TaskDraft } from './draft.svelte';

  let { draft }: { draft: TaskDraft } = $props();
  const TIER_HINT: Record<EffortTier, MessageKey> = { EASY: 'tier.easyHint', MEDIUM: 'tier.mediumHint', HARD: 'tier.hardHint' };
</script>

<div class="choice-grid" role="radiogroup" aria-label={t('task.effort')}>
  {#each TIERS as id (id)}
    <button type="button" class="choice-card" role="radio" aria-checked={draft.tier === id} data-tier={id} onclick={() => (draft.tier = id)}>
      <span class="choice-card-title">{tierLabel(id)} <span class="t-data-small">{BASE_XP[id]} XP</span></span>
      <span class="choice-card-text">{t(TIER_HINT[id])}</span>
    </button>
  {/each}
</div>
