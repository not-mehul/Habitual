<script lang="ts">
  // How Habitual works: one short section per idea, opened from the
  // Profile, or at a section from one of Today's one-time tips.
  import { tick } from 'svelte';
  import { t } from '../i18n';
  import { GUIDE, type GuideSection } from '../lib/guide';
  import { ui } from '../state/ui.svelte';
  import Icon from './ui/Icon.svelte';
  import Sheet from './ui/Sheet.svelte';

  let { section }: { section: GuideSection } = $props();

  $effect(() => {
    const id = section;
    if (id === 'xp') return;
    void tick().then(() => document.getElementById(`guide-${id}`)?.scrollIntoView({ block: 'start' }));
  });
</script>

<Sheet title={t('guide.title')} onclose={() => (ui.guide = null)}>
  <div class="guide">
    {#each GUIDE as g (g.id)}
      <section class="guide-section" id="guide-{g.id}" class:is-current={g.id === section}>
        <h3 class="guide-title"><Icon name={g.icon} />{t(g.title)}</h3>
        <p class="t-body-small">{t(g.text)}</p>
      </section>
    {/each}
  </div>
</Sheet>
