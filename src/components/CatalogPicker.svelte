<script lang="ts">
  import { SvelteSet } from 'svelte/reactivity';
  // The starter catalog as a checklist: each domain a group that opens to
  // its tasks, with one switch for the whole group.
  import { CATALOG, type CatalogDomain, type CatalogTask } from '../domain/catalog';
  import { skillIcon } from '../domain/icons';
  import { t } from '../i18n';
  import { ruleLabel, tierLabel, timeModeLabel } from '../lib/labels';
  import Icon from './ui/Icon.svelte';

  interface Props {
    /** Domain keys to show; all when left out. */
    domains?: readonly string[];
    /** Catalog keys already added, shown as added and not offered again. */
    added?: ReadonlySet<string>;
    selected: Set<string>;
    onchange: (selected: Set<string>) => void;
  }

  let { domains, added = new Set(), selected, onchange }: Props = $props();
  const shown = $derived(CATALOG.filter((d) => !domains || domains.includes(d.key)));
  let open = $state<string | null>(null);

  const offered = (d: CatalogDomain) => d.tasks.filter((task) => !added.has(task.key));
  const chosen = (d: CatalogDomain) => offered(d).filter((task) => selected.has(task.key)).length;
  function toggle(key: string) {
    const next = new SvelteSet(selected);
    if (next.has(key)) next.delete(key);
    else next.add(key);
    onchange(next);
  }
  function toggleAll(d: CatalogDomain) {
    const next = new SvelteSet(selected);
    const all = chosen(d) === offered(d).length;
    for (const task of offered(d)) {
      if (all) next.delete(task.key);
      else next.add(task.key);
    }
    onchange(next);
  }
  const recurrence = (task: CatalogTask) =>
    task.scheduleMode === 'REPEATABLE_ANYTIME' ? t('schedule.anytime') : ruleLabel(task.rule('2026-01-01'));
</script>

<ul class="catalog">
  {#each shown as d (d.key)}
    {@const left = offered(d).length}
    <li class="panel catalog-domain" data-domain={d.key}>
      <div class="catalog-head">
        <button type="button" class="catalog-open" aria-expanded={open === d.key} onclick={() => (open = open === d.key ? null : d.key)}>
          <span class="skill-icon" aria-hidden="true"><Icon name={skillIcon(d.icon)} size={20} /></span>
          <span class="catalog-name">
            <span class="t-card-title">{d.name}</span>
            <span class="task-meta">
              <span>{left ? t('catalog.chosen', { chosen: chosen(d), count: left }) : t('catalog.allAdded')}</span>
              <span>{t('catalog.freshness', { count: d.freshnessDays })}</span>
            </span>
          </span>
          <Icon name="chevronDown" class={open === d.key ? 'is-open' : ''} />
        </button>
        {#if left}
          <input
            type="checkbox"
            class="check"
            aria-label={t('catalog.all', { name: d.name })}
            checked={chosen(d) === left}
            indeterminate={chosen(d) > 0 && chosen(d) < left}
            onchange={() => toggleAll(d)}
          />
        {/if}
      </div>
      {#if open === d.key}
        <ul class="catalog-tasks">
          {#each d.tasks as task (task.key)}
            <li>
              <label class="check-row" class:is-added={added.has(task.key)}>
                <input type="checkbox" class="check" data-key={task.key} checked={added.has(task.key) || selected.has(task.key)} disabled={added.has(task.key)} onchange={() => toggle(task.key)} />
                <span class="catalog-task">
                  <span>{task.title}</span>
                  <span class="task-meta">
                    <span>{tierLabel(task.effortTier)}</span>
                    <span>{recurrence(task)}</span>
                    {#if task.timeMode}<span>{timeModeLabel(task.timeMode)}{task.targetMinutes ? ` ${task.targetMinutes} min` : ''}</span>{/if}
                  </span>
                </span>
              </label>
            </li>
          {/each}
        </ul>
      {/if}
    </li>
  {/each}
</ul>
