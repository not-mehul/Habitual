<script lang="ts">
  // Every task, grouped by skill, with a filter, the catalog, and the
  // archive of finished one-offs and retired chores.
  import { isDue } from '../domain/schedule';
  import { skillIcon } from '../domain/icons';
  import type { Task } from '../domain/types';
  import { t } from '../i18n';
  import { habitual } from '../state/habitual.svelte';
  import { ui } from '../state/ui.svelte';
  import EmptyState from './ui/EmptyState.svelte';
  import Icon from './ui/Icon.svelte';
  import TaskRow from './TaskRow.svelte';

  type Filter = 'all' | 'due' | 'boosted' | 'hard';
  let filter = $state<Filter>('all');
  let showArchived = $state(false);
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
        tasks: habitual.tasks.filter((t) => t.skillId === skill.id && keep(t)).sort((a, b) => a.title.localeCompare(b.title)),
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
    <div class="chip-row filter-row" role="group" aria-label={t('filter.label')}>
      {#each FILTERS as f (f.id)}
        <button type="button" class="chip" aria-pressed={filter === f.id} onclick={() => (filter = f.id)}>{t(f.key)}</button>
      {/each}
    </div>

    {#each groups as group (group.skill.id)}
      <h3 class="list-head"><Icon name={skillIcon(group.skill.icon)} size={16} />{group.skill.name}</h3>
      <ul class="panel task-list">
        {#each group.tasks as task (task.id)}<TaskRow {task} showDue={filter === 'due'} />{/each}
      </ul>
    {:else}
      <p class="empty-match">{t('tasks.noMatch')}</p>
      <p class="empty-match"><button type="button" class="btn btn-muted" onclick={() => (filter = 'all')}>{t('filter.clear')}</button></p>
    {/each}
  {/if}

  <div class="btn-row tasks-actions">
    <button type="button" class="btn btn-secondary" id="openCatalog" onclick={() => (ui.catalogOpen = true)}>{t('catalog.open')}</button>
  </div>

  {#if archived.length}
    <button type="button" class="list-head list-toggle" aria-expanded={showArchived} onclick={() => (showArchived = !showArchived)}>
      {t('tasks.archived')} <span class="badge">{archived.length}</span>
      <Icon name="chevronDown" class={showArchived ? 'is-open' : ''} />
    </button>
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
