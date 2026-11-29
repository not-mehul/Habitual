<script lang="ts">
  // The skills: each a part of life, levelling on its own curve, and
  // rusting gently when left alone.
  import { t } from '../i18n';
  import { habitual } from '../state/habitual.svelte';
  import { ui } from '../state/ui.svelte';
  import EmptyState from './ui/EmptyState.svelte';
  import Icon from './ui/Icon.svelte';
  import SkillCard from './SkillCard.svelte';

  let showArchived = $state(false);
  const RUST_ORDER = { RUSTY: 0, AT_RISK: 1, ACTIVE: 2 } as const;
  const skills = $derived([...habitual.skills].sort((a, b) => RUST_ORDER[a.rustStatus] - RUST_ORDER[b.rustStatus] || b.totalSkillXP - a.totalSkillXP));
</script>

<section id="view-skills" aria-labelledby="tab-skills">
  <div class="section-head">
    <h2>{t('skills.title')}</h2>
    <span class="t-data-small">{t('skills.count', { count: skills.length })}</span>
  </div>

  {#if skills.length === 0}
    <EmptyState icon="award" title={t('skills.emptyTitle')} text={t('skills.emptyText')} action={t('skill.new')} onaction={() => (ui.skillForm = { mode: 'create' })} />
  {:else}
    <ul class="skill-grid dd-stagger">
      {#each skills as skill (skill.id)}<SkillCard {skill} />{/each}
    </ul>
    <p class="t-hint skills-hint">{t('skills.rustHint')}</p>
  {/if}

  {#if habitual.archivedSkills.length}
    <button type="button" class="list-head list-toggle" aria-expanded={showArchived} onclick={() => (showArchived = !showArchived)}>
      {t('skills.archived')} <span class="badge">{habitual.archivedSkills.length}</span>
      <Icon name="chevronDown" class={showArchived ? 'is-open' : ''} />
    </button>
    {#if showArchived}
      <ul class="skill-grid">
        {#each habitual.archivedSkills as skill (skill.id)}<SkillCard {skill} />{/each}
      </ul>
    {/if}
  {/if}

  <button type="button" class="fab" id="addSkill" aria-label={t('skill.new')} onclick={() => (ui.skillForm = { mode: 'create' })}><Icon name="plus" size={22} /></button>
</section>
