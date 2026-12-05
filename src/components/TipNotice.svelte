<script lang="ts">
  // One-time tips (not in the guide): the first time a Boss Project spawns
  // or a Streak Freeze is spent, Today says what it means, once, with a
  // way into How Habitual works. (Rust has its own notice on Today.)
  import { t } from '../i18n';
  import type { Tip } from '../lib/guide';
  import type { IconName } from '../domain/icons';
  import { habitual } from '../state/habitual.svelte';
  import { ui } from '../state/ui.svelte';
  import Icon from './ui/Icon.svelte';

  const seen = $derived(new Set(habitual.settings.seenTips));
  const tip = $derived.by((): { id: Tip; icon: IconName; title: string; text: string } | null => {
    const doc = habitual.doc;
    if (!seen.has('boss') && doc.bossProjectState.status === 'ACTIVE') return { id: 'boss', icon: 'swords', title: t('tip.bossTitle'), text: t('tip.boss') };
    if (!seen.has('freeze') && doc.dailySummaries.some((d) => d.dayOutcome === 'STREAK_FROZEN')) return { id: 'freeze', icon: 'snowflake', title: t('tip.freezeTitle'), text: t('tip.freeze') };
    return null;
  });

  function done(id: Tip) {
    void habitual.updateSettings({ seenTips: [...habitual.settings.seenTips, id] });
  }
  function learn(id: Tip) {
    done(id);
    ui.guide = id === 'freeze' ? 'streak' : id;
  }
</script>

{#if tip}
  <div class="notice tip-notice" role="status" id="tip-{tip.id}">
    <Icon name={tip.icon} />
    <span class="notice-text">
      <span class="notice-title">{tip.title}</span>
      <span class="notice-detail">{tip.text}</span>
      <span class="tip-actions">
        <button type="button" class="text-action" id="tipLearn" onclick={() => learn(tip.id)}>{t('tip.learnMore')}</button>
        <button type="button" class="text-action" id="tipDismiss" onclick={() => done(tip.id)}>{t('tip.dismiss')}</button>
      </span>
    </span>
  </div>
{/if}
