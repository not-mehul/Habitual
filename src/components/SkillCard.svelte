<script lang="ts">
  // A skill (style.md §7.2, a card): its level and mastery, progress to the
  // next level, and how fresh it is.
  import { freshnessLeft } from '../domain/engine';
  import { skillIcon } from '../domain/icons';
  import { masteryTitle, prestigeStars, skillProgress } from '../domain/progression';
  import type { Skill } from '../domain/types';
  import { n, t } from '../i18n';
  import { rustLabel } from '../lib/labels';
  import { ui } from '../state/ui.svelte';
  import Icon from './ui/Icon.svelte';

  let { skill }: { skill: Skill } = $props();
  const progress = $derived(skillProgress(skill.totalSkillXP));
  const stars = $derived(prestigeStars(progress.level));
  const left = $derived(freshnessLeft(skill));
</script>

<li>
  <button type="button" class="panel skill-card dd-pressable dd-lift" data-skill={skill.id} onclick={() => (ui.skillId = skill.id)}>
    <span class="skill-icon" aria-hidden="true"><Icon name={skillIcon(skill.icon)} size={22} /></span>
    <span class="skill-body">
      <span class="t-card-title">{skill.name}</span>
      <span class="skill-mastery">{masteryTitle(progress.level, skill.name)}</span>
      <span class="meter" aria-hidden="true"><span class="meter-fill" style:width="{progress.fraction * 100}%"></span></span>
      <span class="task-meta">
        <span class="tabular">{t('skill.xpToNext', { xp: n(progress.toNext) })}</span>
        <span class="rust rust-{skill.rustStatus.toLowerCase()}">
          {skill.rustStatus === 'ACTIVE' ? t('rust.freshFor', { count: left }) : skill.rustStatus === 'AT_RISK' ? t('rust.atRiskLeft', { count: left }) : rustLabel(skill.rustStatus)}
        </span>
      </span>
    </span>
    <span class="skill-level">
      <span class="level-badge">{progress.level}</span>
      {#if stars}<span class="stars" aria-label={t('skill.stars', { count: stars })}>{#each Array.from({ length: Math.min(stars, 5) }, (_v, i) => i) as i (i)}<Icon name="star" size={12} />{/each}{#if stars > 5}<span class="t-data-small">+{stars - 5}</span>{/if}</span>{/if}
    </span>
  </button>
</li>
