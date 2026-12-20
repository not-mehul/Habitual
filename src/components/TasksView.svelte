<script lang="ts">
  // Every task, grouped by skill under headings that stay in view, with a
  // search, a filter, the catalog, and the archive of finished one-offs and
  // retired chores.
  import { staggerOnce } from '../lib/motion';
  import { matchesQuery, queryWords, searchKeys } from 'dusk-dawn';
  import { isDue } from '../domain/schedule';
  import { skillIcon } from '../domain/icons';
  import type { Task } from '../domain/types';
  import { t } from '../i18n';
  import { habitual } from '../state/habitual.svelte';
  import { ui } from '../state/ui.svelte';
  import EmptyState from './ui/EmptyState.svelte';
  import Icon from './ui/Icon.svelte';
  import TaskRow from './TaskRow.svelte';
  import SectionHead from './ui/SectionHead.svelte';

  type Filter = 'all' | 'due' | 'boosted' | 'hard';
  let filter = $state<Filter>('all');
  let showArchived = $state(false);
  let query = $state('');
  // Every word, in any order, accents ignored (style.md §8.19); "/" finds the box, Escape clears it.
  const words = $derived(queryWords(query));
  const found = (task: Task) => matchesQuery(query, task.title, task.notes);
  const FILTERS: { id: Filter; key: 'filter.all' | 'filter.due' | 'filter.boosted' | 'filter.hard' }[] = [
    { id: 'all', key: 'filter.all' },
    { id: 'due', key: 'filter.due' },
    { id: 'boosted', key: 'filter.boosted' },
    { id: 'hard', key: 'filter.hard' },
  ];

  const keep = (task: Task) =>
    filter === 'all' ||
    (filter === 'due' && isDue(task, habitual.today)) ||
    (filter === 'boosted' && task.isBoostedThisWeek) ||
    (filter === 'hard' && task.effortTier === 'HARD');

  const groups = $derived(
    habitual.skills
      .map((skill) => ({
        skill,
        tasks: habitual.tasks.filter((t) => t.skillId === skill.id && keep(t) && found(t)).sort((a, b) => Number(b.pinned) - Number(a.pinned) || a.title.localeCompare(b.title)),
      }))
      .filter((g) => g.tasks.length),
  );
  const archived = $derived(habitual.doc.tasks.filter((t) => t.isArchived).sort((a, b) => (b.lastCompletedDate ?? '').localeCompare(a.lastCompletedDate ?? '')));
</script>

<section id="view-tasks" aria-labelledby="tab-tasks">
  <div class="section-head">
    <h2>{t('tasks.title')}</h2>
    <span class="t-data-small">{t('tasks.count', { count: habitual.tasks.length })}</span>
  </div>

  {#if habitual.tasks.length === 0}
    <EmptyState icon="list" title={t('today.emptyTitle')} text={t('today.emptyText')} action={t('catalog.open')} onaction={() => (ui.catalogOpen = true)} />
  {:else}
    <label class="search-field">
      <Icon name="search" />
      <span class="visually-hidden">{t('tasks.search')}</span>
      <input class="input" type="search" id="taskSearch" bind:value={query} use:searchKeys={{ onclear: () => (query = '') }} placeholder={t('tasks.search')} enterkeyhint="search" autocomplete="off" />
    </label>
    <div class="chip-row filter-row" role="group" aria-label={t('filter.label')}>
      {#each FILTERS as f (f.id)}
        <button type="button" class="chip" aria-pressed={filter === f.id} onclick={() => (filter = f.id)}>{t(f.key)}</button>
      {/each}
    </div>

    {#each groups as group (group.skill.id)}
      <SectionHead icon={skillIcon(group.skill.icon)} title={group.skill.name} count={group.tasks.length} sticky />
      <ul class="panel task-list" use:staggerOnce={`tasks-${group.skill.id}`}>
        {#each group.tasks as task (task.id)}<TaskRow {task} showDue={filter === 'due'} showSkill={false} />{/each}
      </ul>
    {:else}
      <p class="empty-match">{words.length ? t('tasks.noSearchMatch') : t('tasks.noMatch')}</p>
      <p class="empty-match">
        <button
          type="button"
          class="btn btn-muted"
          onclick={() => {
            filter = 'all';
            query = '';
          }}>{t('filter.clear')}</button
        >
      </p>
    {/each}
  {/if}

  <div class="btn-row tasks-actions">
    <button type="button" class="btn btn-secondary" id="openCatalog" onclick={() => (ui.catalogOpen = true)}>{t('catalog.open')}</button>
  </div>

  {#if archived.length}
    <SectionHead title={t('tasks.archived')} count={archived.length} open={showArchived} ontoggle={() => (showArchived = !showArchived)} />
    {#if showArchived}
      <ul class="panel task-list is-quiet">
        {#each archived as task (task.id)}
          <li class="upcoming-row">
            <button type="button" class="task-main dd-pressable" onclick={() => (ui.taskId = task.id)}>
              <span class="task-title">{task.title}</span>
              <span class="task-meta">{habitual.skill(task.skillId)?.name ?? ''}</span>
            </button>
          </li>
        {/each}
      </ul>
    {/if}
  {/if}

  <button type="button" class="fab" id="addTask" aria-label={t('task.new')} onclick={() => (ui.taskForm = { mode: 'create' })}><Icon name="plus" size={22} /></button>
</section>
