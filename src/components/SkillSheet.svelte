<script lang="ts">
  // A skill's detail: level, mastery, prestige, freshness, and its tasks.
  // Edit in the header, New task at the foot, Archive a quiet line at the end.
  import { freshnessLeft } from '../domain/engine';
  import { skillIcon } from '../domain/icons';
  import { masteryTier, nextMasteryTier, prestigeStars, skillProgress } from '../domain/progression';
  import { n, t } from '../i18n';
  import { fail } from '../lib/actions';
  import { rustLabel } from '../lib/labels';
  import { habitual } from '../state/habitual.svelte';
  import { ui } from '../state/ui.svelte';
  import Icon from './ui/Icon.svelte';
  import Sheet from './ui/Sheet.svelte';
  import TaskRow from './TaskRow.svelte';

  let { skillId }: { skillId: string } = $props();
  const skill = $derived(habitual.skill(skillId));
  const progress = $derived(skillProgress(skill?.totalSkillXP ?? 0));
  const tier = $derived(masteryTier(progress.level));
  const next = $derived(nextMasteryTier(progress.level));
  const stars = $derived(prestigeStars(progress.level));
  const tasks = $derived(habitual.tasks.filter((t) => t.skillId === skillId).sort((a, b) => a.title.localeCompare(b.title)));
  const close = () => (ui.skillId = null);

  // Archiving goes at once, with Undo in the toast (style.md §8.12): its XP
  // and history stay, so nothing needs asking first.
  async function archive(archived: boolean) {
    if (!skill) return;
    const { id, name } = skill;
    try {
      await habitual.archiveSkill(id, archived);
      ui.notify(
        archived ? t('skill.archived', { name }) : t('skill.restored', { name }),
        'info',
        archived ? { label: t('action.undo'), run: () => void habitual.archiveSkill(id, false).catch(fail) } : undefined,
      );
      if (archived) close();
    } catch (err) {
      fail(err);
    }
  }
</script>

{#if skill}
  <Sheet title={skill.name} onclose={close}>
    {#snippet actions()}
      <button type="button" class="btn-icon" id="editSkill" aria-label={t('action.edit')} title={t('action.edit')} onclick={() => (ui.skillForm = { mode: 'edit', skillId: skill.id })}>
        <Icon name="pencil" size={20} />
      </button>
    {/snippet}
    {#snippet footer()}
      {#if skill.isArchived}
        <button type="button" class="btn btn-primary" onclick={() => void archive(false)}><Icon name="history" />{t('action.restore')}</button>
      {:else}
        <button type="button" class="btn btn-primary" id="newTaskInSkill" onclick={() => (ui.taskForm = { mode: 'create', skillId: skill.id })}><Icon name="plus" />{t('task.new')}</button>
      {/if}
    {/snippet}
    <div class="skill-hero">
      <span class="skill-icon is-large" aria-hidden="true"><Icon name={skillIcon(skill.icon)} size={28} /></span>
      <div>
        <p class="eyebrow">{t('skill.tier', { numeral: tier.numeral })}</p>
        <p class="t-card-title">{tier.name} <span class="t-hint">{t('skill.of', { name: skill.name })}</span></p>
        <p class="t-data-small">{t('profile.level', { level: progress.level })} · {n(skill.totalSkillXP)} XP{#if stars}&#32;·&#32;{t('skill.stars', { count: stars })}{/if}</p>
      </div>
      <span class="level-badge">{progress.level}</span>
    </div>
    <div class="meter"><div class="meter-fill" style:width="{progress.fraction * 100}%"></div></div>
    <p class="field-hint">
      {t('skill.xpToNext', { xp: n(progress.toNext) })}{#if next}&#32;·&#32;{t('skill.nextTier', { tier: next.name, level: next.level })}{/if}
    </p>

    {#if !skill.isArchived}
      <div class="notice" class:is-success={skill.rustStatus === 'ACTIVE'} class:is-error={skill.rustStatus === 'RUSTY'} role="status">
        <Icon name={skill.rustStatus === 'ACTIVE' ? 'sparkles' : 'rust'} />
        <span class="notice-text">
          <span class="notice-title">{rustLabel(skill.rustStatus)}</span>
          <span class="notice-detail">
            {skill.rustStatus === 'RUSTY' ? t('rust.rustyDetail') : t('rust.daysLeft', { count: freshnessLeft(skill), window: skill.freshnessWindowDays })}
          </span>
        </span>
      </div>
    {/if}

    <p class="t-field-label">{t('skill.tasks', { count: tasks.length })}</p>
    {#if tasks.length}
      <ul class="task-list">
        {#each tasks as task (task.id)}<TaskRow {task} />{/each}
      </ul>
    {:else}
      <p class="empty-match">{t('skill.noTasks')}</p>
    {/if}

    {#if !skill.isArchived}
      <button type="button" class="text-action is-danger" id="archiveSkill" onclick={() => void archive(true)}><Icon name="archive" size={16} />{t('skill.archiveLine')}</button>
    {/if}
  </Sheet>
{/if}
