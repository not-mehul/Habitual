<script lang="ts">
  // The Badge Cabinet (build guide §10): every medal on a shelf by
  // category, struck for those won and in stone, with the way still to go,
  // for the rest. The hidden feats stay hidden until found. A medal opens
  // its own card.
  import { staggerOnce } from '../lib/motion';
  import { ACHIEVEMENTS, CATEGORIES, progressOf, type Category } from '../domain/achievements';
  import { facts } from '../domain/facts';
  import { n, t } from '../i18n';
  import { closest } from '../lib/badges';
  import { habitual } from '../state/habitual.svelte';
  import { ui } from '../state/ui.svelte';
  import Sheet from './ui/Sheet.svelte';
  import SectionHead from './ui/SectionHead.svelte';
  import Medal from './ui/Medal.svelte';

  const f = $derived(facts(habitual.doc, habitual.now));
  let category = $state<Category>('streak');
  const shown = $derived(ACHIEVEMENTS.filter((a) => a.category === category));
  const unlockedIn = (key: Category) => ACHIEVEMENTS.filter((a) => a.category === key && habitual.doc.achievements[a.id]).length;
  const total = $derived(Object.keys(habitual.doc.achievements).length);
  const near = $derived(closest(habitual.doc, habitual.now, 4));
  const close = () => (ui.badgesOpen = false);
  const open = (id: string) => (ui.detail = { kind: 'badge', id });
</script>

<Sheet title={t('badges.title')} onclose={close}>
  <p class="t-hint">{t('badges.count', { unlocked: total, total: ACHIEVEMENTS.length })}</p>

  {#if near.length}
    <SectionHead title={t('badges.closest')} />
    <ul class="medal-grid is-shelf">
      {#each near as { badge, count, fraction } (badge.id)}
        <li>
          <Medal {badge} locked progress={fraction} state="{n(count)} / {n(badge.target)}" onclick={() => open(badge.id)} />
        </li>
      {/each}
    </ul>
  {/if}

  <div class="cat-row" id="badgeCategory" role="radiogroup" aria-label={t('badges.categories')}>
    {#each CATEGORIES as c (c.key)}
      <button type="button" class="chip" role="radio" aria-checked={category === c.key} data-value={c.key} title={c.name} onclick={() => (category = c.key)}>
        {c.short}<span class="cat-count tabular">{unlockedIn(c.key)}/{ACHIEVEMENTS.filter((a) => a.category === c.key).length}</span>
      </button>
    {/each}
  </div>
  <SectionHead title={CATEGORIES.find((c) => c.key === category)?.name ?? ''} />
  <ul class="medal-grid" id="badgeList" use:staggerOnce={'badges'}>
    {#each shown as a (a.id)}
      {@const won = !!habitual.doc.achievements[a.id]}
      {@const masked = a.isHidden && !won}
      {@const count = progressOf(a, f)}
      <li data-badge={a.id}>
        <Medal
          badge={a}
          {won}
          locked={!won}
          progress={!won && !masked && a.target > 1 ? count / a.target : undefined}
          title={masked ? t('badges.hidden') : a.title}
          state={won ? t('badges.won') : masked ? t('badges.found') : a.target > 1 ? `${n(count)} / ${n(a.target)}` : t('badges.notYet')}
          onclick={() => open(a.id)}
        />
      </li>
    {/each}
  </ul>
</Sheet>
