<script lang="ts">
  // Today: the day's goal and streak, what is due, what can be done any
  // time, and what was done (with Undo, for today only).
  import { addDays, daysBetween } from '../domain/dates';
  import { profileProgress, rankName } from '../domain/progression';
  import { isDue, isOverdue } from '../domain/schedule';
  import type { Task } from '../domain/types';
  import { longDate, n, shortDate, t, timeOfDay } from '../i18n';
  import { undo } from '../lib/actions';
  import { habitual } from '../state/habitual.svelte';
  import { ui } from '../state/ui.svelte';
  import EmptyState from './ui/EmptyState.svelte';
  import Icon from './ui/Icon.svelte';
  import TaskRow from './TaskRow.svelte';
  import BossPanel from './BossPanel.svelte';
  import QuickPick from './QuickPick.svelte';
  import { Select } from 'dusk-dawn';
  import { isFiltering, matchesFilter, NO_FILTER, type EnergyFilter } from '../domain/filters';

  const today = $derived(habitual.today);
  const p = $derived(habitual.profile);
  const goal = $derived(p.activeDailyXPGoal);
  const xp = $derived(habitual.todayXP);
  const met = $derived(xp >= goal);
  const progress = $derived(profileProgress(p.totalProfileXP));

  const TIER_ORDER = { HARD: 0, MEDIUM: 1, EASY: 2 } as const;
  const byUrgency = (a: Task, b: Task) =>
    (a.nextDueDate ?? '').localeCompare(b.nextDueDate ?? '') || TIER_ORDER[a.effortTier] - TIER_ORDER[b.effortTier] || a.title.localeCompare(b.title);

  // The Energy Filter narrows every list below, and Quick Pick draws from what it leaves.
  const filter = $derived(ui.energy);
  const filtering = $derived(isFiltering(filter));
  const shown = $derived(habitual.tasks.filter((t) => matchesFilter(habitual.doc, t, filter, today)));
  const overdue = $derived(shown.filter((t) => isOverdue(t, today)).sort(byUrgency));
  const dueToday = $derived(shown.filter((t) => t.nextDueDate === today).sort(byUrgency));
  const anytime = $derived(
    shown.filter((t) => t.scheduleMode === 'REPEATABLE_ANYTIME' || (t.scheduleMode === 'ONE_OFF' && !t.nextDueDate)).sort((a, b) => a.title.localeCompare(b.title)),
  );
  const weekAhead = $derived(addDays(today, 7));
  const upcoming = $derived(shown.filter((t) => !isDue(t, today) && t.nextDueDate && t.nextDueDate <= weekAhead).sort(byUrgency));
  const actionable = $derived([...overdue, ...dueToday, ...anytime]);
  let picking = $state(false);
  const toggle = (key: 'lowEnergy' | 'dueOnly' | 'rustRecovery') => (ui.energy = { ...filter, [key]: !filter[key] });
  const skillOptions = $derived([{ value: '', label: t('filter.everySkill') }, ...habitual.skills.map((s) => ({ value: s.id, label: s.name }))]);
  const setSkill = (id: string) => (ui.energy = { ...filter, skillIds: id ? [id] : [] } satisfies EnergyFilter);
  const done = $derived([...habitual.todaysRecords].reverse());
  const rusty = $derived(habitual.skills.filter((s) => s.rustStatus === 'RUSTY').length);
  const vacationToday = $derived(p.vacation.isActive && !!p.vacation.startDate && p.vacation.startDate <= today);
</script>

<section id="view-today" class="today" aria-labelledby="tab-today">
  <div class="panel day-panel">
    <div class="day-goal">
      <p class="t-field-label">{t('today.goal')}</p>
      <p class="day-xp"><span class="t-verdict tabular" class:t-emphasized={met}>{n(xp)}</span><span class="day-of">/ {n(goal)} XP</span></p>
      <div class="meter" role="progressbar" aria-label={t('today.goal')} aria-valuemin={0} aria-valuemax={goal} aria-valuenow={Math.min(xp, goal)}>
        <div class="meter-fill" class:is-complete={met} style:width="{Math.min(100, (xp / goal) * 100)}%"></div>
      </div>
      <p class="t-hint">{met ? t('today.goalMet') : t('today.toGo', { xp: n(goal - xp) })}</p>
    </div>
    <dl class="day-stats">
      <div>
        <dt class="t-field-label">{t('today.streak')}</dt>
        <dd class="t-stat tabular"><Icon name="flame" size={18} />{habitual.streak}</dd>
      </div>
      <div>
        <dt class="t-field-label">{t('token.freezesShort')}</dt>
        <dd class="t-stat tabular"><Icon name="snowflake" size={18} />{p.tokens.streakFreezes}</dd>
      </div>
      <div>
        <dt class="t-field-label">{t('token.boostsShort')}</dt>
        <dd class="t-stat tabular"><Icon name="zap" size={18} />{p.weeklyBoosts.remaining}</dd>
      </div>
    </dl>
    <button type="button" class="day-level dd-pressable" onclick={() => ui.go('profile')}>
      <span class="level-badge" aria-hidden="true">{progress.level}</span>
      <span class="day-level-text">
        <span class="t-body-small">{t('profile.levelLine', { level: progress.level, rank: rankName(progress.level) })}</span>
        <span class="meter"><span class="meter-fill" style:width="{progress.fraction * 100}%"></span></span>
      </span>
      <Icon name="chevronRight" class="settings-row-chevron" />
    </button>
  </div>

  {#if habitual.clockBehind}
    <div class="notice is-error" role="alert" id="clockBehind">
      <Icon name="clock" />
      <span class="notice-text">
        <span class="notice-title">{t('clock.behindTitle')}</span>
        <span class="notice-detail">{t('clock.behindDetail')}</span>
      </span>
    </div>
  {/if}
  {#if vacationToday && p.vacation.endDate}
    <div class="notice is-success" role="status">
      <Icon name="umbrella" />
      <span class="notice-text">
        <span class="notice-title">{t('vacation.onUntil', { date: longDate(p.vacation.endDate) })}</span>
        <span class="notice-detail">{t('vacation.onDetail')}</span>
      </span>
    </div>
  {/if}
  {#if p.pendingDailyXPGoal !== null}
    <div class="notice" role="status">
      <Icon name="clock" />
      <span class="notice-text"><span class="notice-title">{t('goal.pending', { goal: p.pendingDailyXPGoal })}</span></span>
    </div>
  {/if}
  {#if rusty}
    <button type="button" class="notice is-error" onclick={() => ui.go('skills')}>
      <Icon name="rust" />
      <span class="notice-text">
        <span class="notice-title">{t('today.rusty', { count: rusty })}</span>
        <span class="notice-detail">{t('today.rustyDetail')}</span>
      </span>
      <Icon name="chevronRight" class="notice-chevron" />
    </button>
  {/if}

  <BossPanel />

  {#if habitual.tasks.length > 0}
    <div class="energy-bar" role="group" aria-label={t('filter.energy')}>
      <div class="chip-row">
        <button type="button" class="chip" id="filterLow" aria-pressed={filter.lowEnergy} onclick={() => toggle('lowEnergy')}><Icon name="battery" />{t('filter.low')}</button>
        <button type="button" class="chip" id="filterDue" aria-pressed={filter.dueOnly} onclick={() => toggle('dueOnly')}>{t('filter.due')}</button>
        <button type="button" class="chip" id="filterRust" aria-pressed={filter.rustRecovery} onclick={() => toggle('rustRecovery')}>{t('filter.rust')}</button>
      </div>
      <div class="energy-row">
        <Select label={t('filter.skill')} value={filter.skillIds[0] ?? ''} options={skillOptions} onchange={setSkill} />
        <button type="button" class="btn btn-secondary" id="quickPick" disabled={actionable.length === 0} onclick={() => (picking = true)}><Icon name="shuffle" />{t('pick.button')}</button>
      </div>
    </div>
    {#if filtering && actionable.length === 0 && upcoming.length === 0}
      <p class="empty-match">{t('filter.nothing')}</p>
      <p class="empty-match"><button type="button" class="btn btn-muted" onclick={() => (ui.energy = NO_FILTER)}>{t('filter.clear')}</button></p>
    {/if}
  {/if}
  {#if picking}<QuickPick pool={actionable} onclose={() => (picking = false)} />{/if}

  {#if habitual.tasks.length === 0}
    <EmptyState icon="list" title={t('today.emptyTitle')} text={t('today.emptyText')} action={t('catalog.open')} onaction={() => (ui.catalogOpen = true)} />
  {:else}
    {#if overdue.length}
      <h2 class="list-head">{t('today.overdue')} <span class="badge">{overdue.length}</span></h2>
      <ul class="panel task-list">
        {#each overdue as task (task.id)}<TaskRow {task} showDue />{/each}
      </ul>
    {/if}
    {#if dueToday.length || !filtering}<h2 class="list-head">{t('today.due')} {#if dueToday.length}<span class="badge">{dueToday.length}</span>{/if}</h2>{/if}
    {#if dueToday.length}
      <ul class="panel task-list">
        {#each dueToday as task (task.id)}<TaskRow {task} />{/each}
      </ul>
    {:else if !filtering}
      <p class="empty-match">{overdue.length ? t('today.dueNoneOverdue') : t('today.dueNone')}</p>
    {/if}
    {#if anytime.length}
      <h2 class="list-head">{t('today.anytime')}</h2>
      <ul class="panel task-list">
        {#each anytime as task (task.id)}<TaskRow {task} />{/each}
      </ul>
    {/if}
    {#if upcoming.length}
      <h2 class="list-head">{t('today.upcoming')}</h2>
      <ul class="panel task-list is-quiet">
        {#each upcoming as task (task.id)}
          <li class="upcoming-row">
            <button type="button" class="task-main dd-pressable" onclick={() => (ui.taskId = task.id)}>
              <span class="task-title">{task.title}</span>
              <span class="task-meta">
                {task.nextDueDate && daysBetween(today, task.nextDueDate) === 1 ? t('due.tomorrow') : shortDate(task.nextDueDate ?? today)}
              </span>
            </button>
          </li>
        {/each}
      </ul>
    {/if}
  {/if}

  {#if done.length}
    <h2 class="list-head">{t('today.done')} <span class="badge">{done.length}</span></h2>
    <ul class="panel task-list" id="doneToday">
      {#each done as record (record.id)}
        <li class="done-row">
          <span class="done-check" aria-hidden="true"><Icon name="check" size={16} /></span>
          <span class="done-text">
            <span class="task-title">{record.taskTitleSnapshot}</span>
            <span class="task-meta">
              <span>{timeOfDay(record.completedAtTimestamp)}</span>
              {#if record.wasBossProject}<span>{t('boss.short')}</span>{/if}
              {#if record.wasBoosted}<span>{t('boost.short')}</span>{/if}
              {#if record.beatTargetTime}<span>{t('timer.beatPar')}</span>{/if}
              {#if record.clearedSkillRust}<span>{t('rust.cleared')}</span>{/if}
            </span>
          </span>
          <span class="done-xp tabular">+{record.totalXPAwarded}</span>
          <button type="button" class="btn-icon" aria-label={t('today.undo', { title: record.taskTitleSnapshot })} onclick={() => void undo(record.id)}>
            <Icon name="undo" size={18} />
          </button>
        </li>
      {/each}
    </ul>
  {/if}

  <button type="button" class="fab" id="addTask" aria-label={t('task.new')} onclick={() => (ui.taskForm = { mode: 'create' })}><Icon name="plus" size={22} /></button>
</section>
