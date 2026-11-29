<script lang="ts">
  // The Badge Cabinet (build guide §10): every accomplishment by category,
  // its progress, its reward, and the hidden feats kept hidden until found.
  import { ACHIEVEMENTS, CATEGORIES, progressOf, type Category } from '../domain/achievements';
  import { facts } from '../domain/facts';
  import { n, shortDate, t, type MessageKey } from '../i18n';
  import { habitual } from '../state/habitual.svelte';
  import { ui } from '../state/ui.svelte';
  import Icon from './ui/Icon.svelte';
  import Sheet from './ui/Sheet.svelte';
  import { Select } from 'dusk-dawn';

  const f = $derived(facts(habitual.doc, habitual.now));
  let category = $state<Category>('streak');
  const shown = $derived(ACHIEVEMENTS.filter((a) => a.category === category));
  const unlockedIn = (key: Category) => ACHIEVEMENTS.filter((a) => a.category === key && habitual.doc.achievements[a.id]).length;
  const total = $derived(Object.keys(habitual.doc.achievements).length);
  const close = () => (ui.badgesOpen = false);
</script>

<Sheet title={t('badges.title')} onclose={close}>
  <p class="t-hint">{t('badges.count', { unlocked: total, total: ACHIEVEMENTS.length })}</p>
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
  <ul class="badge-list" id="badgeList">
    {#each shown as a (a.id)}
      {@const state = habitual.doc.achievements[a.id]}
      {@const masked = a.isHidden && !state}
      {@const progress = progressOf(a, f)}
      <li class="badge-row" class:is-unlocked={!!state} data-badge={a.id}>
        <span class="badge-medal rarity-{a.tier.toLowerCase()}" aria-hidden="true"><Icon name={state ? 'award' : masked ? 'eyeOff' : 'circle'} size={20} /></span>
        <span class="badge-text">
          <span class="badge-title">{masked ? t('badges.hidden') : a.title}</span>
          <span class="task-meta">
            <span>{t(`rarity.${a.tier.toLowerCase()}` as MessageKey)}</span>
            {#if !masked && a.rewardTitle}<span>{t('badges.titleReward', { title: a.rewardTitle })}</span>{/if}
            {#if !masked && a.rewardReroll}<span>{t('ranks.reroll')}</span>{/if}
          </span>
          {#if !masked}<span class="badge-desc">{a.description}</span>{/if}
          {#if state}
            <span class="t-data-small">{t('badges.unlocked', { date: shortDate(state.unlockedAt.slice(0, 10)) })}</span>
          {:else if !masked && a.target > 1}
            <span class="meter" role="progressbar" aria-label={a.title} aria-valuemin={0} aria-valuemax={a.target} aria-valuenow={progress}><span class="meter-fill" style:width="{(progress / a.target) * 100}%"></span></span>
            <span class="t-data-small tabular">{n(progress)} / {n(a.target)}</span>
          {/if}
        </span>
      </li>
    {/each}
  </ul>
</Sheet>
