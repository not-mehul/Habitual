<script lang="ts">
  // The Badge Cabinet (build guide §10): every medal on a shelf by
  // category, struck for those won and in stone, with the way still to go,
  // for the rest. The hidden feats stay hidden until found. A medal opens
  // its own card.
  import { ACHIEVEMENTS, CATEGORIES, progressOf, type Category } from '../domain/achievements';
  import { facts } from '../domain/facts';
  import { n, t } from '../i18n';
  import { closest } from '../lib/badges';
  import { habitual } from '../state/habitual.svelte';
  import { ui } from '../state/ui.svelte';
  import Art from './ui/Art.svelte';
  import Sheet from './ui/Sheet.svelte';
  import { Select } from 'dusk-dawn';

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
    <h3 class="list-head">{t('badges.closest')}</h3>
    <ul class="medal-grid is-shelf">
      {#each near as { badge, count, fraction } (badge.id)}
        <li>
          <button type="button" class="medal dd-pressable" onclick={() => open(badge.id)}>
            <Art {badge} locked progress={fraction} size={72} />
            <span class="medal-title">{badge.title}</span>
            <span class="medal-state tabular">{n(count)} / {n(badge.target)}</span>
          </button>
        </li>
      {/each}
    </ul>
  {/if}

  <div class="field badge-cats">
    <span class="t-field-label" id="badgeCatLabel">{t('badges.categories')}</span>
    <Select
      id="badgeCategory"
      labelledby="badgeCatLabel"
      value={category}
      options={CATEGORIES.map((c) => ({ value: c.key, label: `${c.name} · ${unlockedIn(c.key)}/${ACHIEVEMENTS.filter((a) => a.category === c.key).length}` }))}
      onchange={(v) => (category = v)}
    />
  </div>
  <ul class="medal-grid" id="badgeList">
    {#each shown as a (a.id)}
      {@const won = !!habitual.doc.achievements[a.id]}
      {@const masked = a.isHidden && !won}
      {@const count = progressOf(a, f)}
      <li data-badge={a.id}>
        <button type="button" class="medal dd-pressable" class:is-won={won} onclick={() => open(a.id)}>
          <Art badge={a} locked={!won} progress={!won && !masked && a.target > 1 ? count / a.target : undefined} size={72} />
          <span class="medal-title">{masked ? t('badges.hidden') : a.title}</span>
          <span class="medal-state tabular">
            {#if won}{t('badges.won')}{:else if masked}{t('badges.found')}{:else if a.target > 1}{n(count)} / {n(a.target)}{:else}{t('badges.notYet')}{/if}
          </span>
        </button>
      </li>
    {/each}
  </ul>
</Sheet>
