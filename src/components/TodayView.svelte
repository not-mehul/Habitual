<script lang="ts">
  // Today, kept simple: the goal as a ring with the XP inside, the streak
  // and tokens as labelled chips, what slipped past its day in its own quiet
  // group, what is due today, what can be done any time (folded while there
  // is due work), the week ahead folded away, and what was done (with Undo,
  // for today only). The Energy Filter waits behind one small chip.
  import { addDays, daysBetween } from '../domain/dates';
  import { profileProgress, rankForLevel, rankName } from '../domain/progression';
  import Art from './ui/Art.svelte';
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
  import CheckInCard from './CheckInCard.svelte';
  import TipNotice from './TipNotice.svelte';
  import QuickPick from './QuickPick.svelte';
  import { Select } from 'dusk-dawn';
  import { isFiltering, matchesFilter, NO_FILTER, type EnergyFilter } from '../domain/filters';
  import SectionHead from './ui/SectionHead.svelte';
  import { Tween } from 'svelte/motion';
  import { cubicOut } from 'svelte/easing';
  import { prefersReducedMotion } from 'dusk-dawn/expressive';
  import { arrive, flourishOn, leave, staggerOnce } from '../lib/motion';

  const today = $derived(habitual.today);
  const p = $derived(habitual.profile);
  const goal = $derived(p.activeDailyXPGoal);
  const xp = $derived(habitual.todayXP);
  const met = $derived(xp >= goal);
  // The number in the ring counts up to what was just earned, as the ring fills.
  const shownXP = Tween.of(() => xp, { duration: prefersReducedMotion() ? 0 : 700, easing: cubicOut });
  const progress = $derived(profileProgress(p.totalProfileXP));

  const TIER_ORDER = { HARD: 0, MEDIUM: 1, EASY: 2 } as const;
  /** Pinned tasks first, then by due date, effort and name. */
  const byUrgency = (a: Task, b: Task) =>
    Number(b.pinned) - Number(a.pinned) ||
    (a.nextDueDate ?? '').localeCompare(b.nextDueDate ?? '') ||
    TIER_ORDER[a.effortTier] - TIER_ORDER[b.effortTier] ||
    a.title.localeCompare(b.title);

  // The Energy Filter narrows every list below, and Quick Pick draws from what it leaves.
  const filter = $derived(ui.energy);
  const filtering = $derived(isFiltering(filter));
  const shown = $derived(habitual.tasks.filter((t) => matchesFilter(habitual.doc, t, filter, today)));
  const overdue = $derived(shown.filter((t) => isOverdue(t, today)).sort(byUrgency));
  const dueToday = $derived(shown.filter((t) => t.nextDueDate === today).sort(byUrgency));
  const anytime = $derived(
    shown.filter((t) => t.scheduleMode === 'REPEATABLE_ANYTIME' || (t.scheduleMode === 'ONE_OFF' && !t.nextDueDate)).sort((a, b) => Number(b.pinned) - Number(a.pinned) || a.title.localeCompare(b.title)),
  );
  const weekAhead = $derived(addDays(today, 7));
  const upcoming = $derived(shown.filter((t) => !isDue(t, today) && t.nextDueDate && t.nextDueDate <= weekAhead).sort(byUrgency));
  const actionable = $derived([...overdue, ...dueToday, ...anytime]);
  const todo = $derived([...overdue, ...dueToday]);
  const rank = $derived(rankForLevel(progress.level));
  let filtersOpen = $state(false);
  // Any time stays out of the way while something is due; the person's own choice wins.
  let anytimeOpen = $state<boolean | null>(null);
  const anytimeShown = $derived(anytimeOpen ?? todo.length === 0);
  let weekOpen = $state(false);
  const activeFilters = $derived([filter.lowEnergy, filter.dueOnly, filter.rustRecovery, filter.skillIds.length > 0].filter(Boolean).length);
  // The goal ring: r = 52 on a 120 box.
  const RING = 2 * Math.PI * 52;
  const toggle = (key: 'lowEnergy' | 'dueOnly' | 'rustRecovery') => (ui.energy = { ...filter, [key]: !filter[key] });
  const skillOptions = $derived([{ value: '', label: t('filter.everySkill') }, ...habitual.skills.map((s) => ({ value: s.id, label: s.name }))]);
  const setSkill = (id: string) => (ui.energy = { ...filter, skillIds: id ? [id] : [] } satisfies EnergyFilter);
  const done = $derived([...habitual.todaysRecords].reverse());
  // A long day's list folds away; a short one stays open.
  let doneOpen = $state<boolean | null>(null);
  const doneShown = $derived(doneOpen ?? done.length <= 5);
  const doneXP = $derived(done.reduce((sum, r) => sum + r.totalXPAwarded, 0));
  const rusty = $derived(habitual.skills.filter((s) => s.rustStatus === 'RUSTY').length);
  const vacationToday = $derived(p.vacation.isActive && !!p.vacation.startDate && p.vacation.startDate <= today);
</script>

<section id="view-today" class="today" aria-labelledby="tab-today">
  <div class="panel day-panel">
    <div class="day-hero">
      <div class="goal-dial" use:flourishOn={{ value: Number(met), play: 'tada' }}>
        <svg class="goal-ring" class:is-met={met} viewBox="0 0 120 120" aria-hidden="true">
          <circle class="goal-ring-track" cx="60" cy="60" r="52" />
          <circle class="goal-ring-fill" cx="60" cy="60" r="52" stroke-dasharray="{RING * Math.min(1, xp / goal)} {RING}" />
        </svg>
        <p class="day-xp">
          <span class="day-xp-value tabular" class:t-emphasized={met}>{n(Math.round(shownXP.current))}</span>
          <span class="day-of tabular">{t('today.of', { goal: n(goal) })}</span>
        </p>
      </div>
      <div class="day-goal">
        <p class="t-field-label">{t('today.goal')}</p>
        <div class="meter visually-hidden" role="progressbar" aria-label={t('today.goal')} aria-valuemin={0} aria-valuemax={goal} aria-valuenow={Math.min(xp, goal)}></div>
        <p class="day-goal-line">{met ? t('today.goalMet') : t('today.toGo', { xp: n(goal - xp) })}</p>
      </div>
    </div>
    <p class="day-stats">
      <span class="day-stat" use:flourishOn={{ value: habitual.streak, play: 'heartbeat' }}><Icon name="flame" size={16} />{habitual.streak}<span class="day-stat-unit">{t('today.streakUnit', { count: habitual.streak })}</span></span>
      <span class="day-stat" use:flourishOn={{ value: p.tokens.streakFreezes, play: 'pop', when: 'change' }}><Icon name="snowflake" size={16} />{p.tokens.streakFreezes}<span class="day-stat-unit">{t('today.freezes', { count: p.tokens.streakFreezes })}</span></span>
      <span class="day-stat" use:flourishOn={{ value: p.weeklyBoosts.remaining, play: 'pop', when: 'change' }}><Icon name="zap" size={16} />{p.weeklyBoosts.remaining}<span class="day-stat-unit">{t('today.boosts', { count: p.weeklyBoosts.remaining })}</span></span>
    </p>
    <button type="button" class="day-level dd-pressable" onclick={() => ui.go('profile')}>
      <span class="day-level-art" use:flourishOn={{ value: progress.level, play: 'tada' }}><Art {rank} size={44} /></span>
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

  <CheckInCard />
  <TipNotice />
  <BossPanel />

  {#if habitual.tasks.length > 0}
    <div class="energy-bar">
      <div class="energy-row">
        <button type="button" class="chip tool-chip" id="filterToggle" title={t('filter.energy')} aria-expanded={filtersOpen || filtering} aria-controls="energyFilter" onclick={() => (filtersOpen = !(filtersOpen || filtering))}>
          <Icon name="battery" />{t('today.filter')}{#if activeFilters}<span class="badge filter-count">{activeFilters}</span>{/if}
        </button>
        <button type="button" class="chip tool-chip" id="quickPick" disabled={actionable.length === 0} onclick={() => (ui.picking = true)}><Icon name="shuffle" />{t('pick.button')}</button>
      </div>
      {#if filtersOpen || filtering}
        <div class="energy-options" id="energyFilter" role="group" aria-label={t('filter.energy')}>
          <div class="chip-row">
            <button type="button" class="chip" id="filterLow" aria-pressed={filter.lowEnergy} onclick={() => toggle('lowEnergy')}>{t('filter.low')}</button>
            <button type="button" class="chip" id="filterDue" aria-pressed={filter.dueOnly} onclick={() => toggle('dueOnly')}>{t('filter.due')}</button>
            <button type="button" class="chip" id="filterRust" aria-pressed={filter.rustRecovery} onclick={() => toggle('rustRecovery')}>{t('filter.rust')}</button>
          </div>
          <Select label={t('filter.skill')} value={filter.skillIds[0] ?? ''} options={skillOptions} onchange={setSkill} />
          {#if filtering}<button type="button" class="btn btn-muted" onclick={() => { ui.energy = NO_FILTER; filtersOpen = false; }}>{t('filter.clear')}</button>{/if}
        </div>
      {/if}
    </div>
    {#if filtering && actionable.length === 0 && upcoming.length === 0}
      <p class="empty-match">{t('filter.nothing')}</p>
      <p class="empty-match"><button type="button" class="btn btn-muted" onclick={() => (ui.energy = NO_FILTER)}>{t('filter.clear')}</button></p>
    {/if}
  {/if}
  {#if ui.picking}<QuickPick pool={actionable} onclose={() => (ui.picking = false)} />{/if}

  {#if habitual.tasks.length === 0}
    <EmptyState icon="list" title={t('today.emptyTitle')} text={t('today.emptyText')} action={t('catalog.open')} onaction={() => (ui.catalogOpen = true)} />
  {:else}
    {#if overdue.length}
      <SectionHead level="h2" title={t('today.overdue')} count={overdue.length} tone="danger" />
      <ul class="panel task-list is-late" id="overdueToday" use:staggerOnce={'today-overdue'}>
        {#each overdue as task (task.id)}<TaskRow {task} showDue />{/each}
      </ul>
    {/if}
    {#if dueToday.length || !overdue.length}<SectionHead level="h2" title={t('today.todo')} count={dueToday.length || undefined} />{/if}
    {#if dueToday.length}
      <ul class="panel task-list" id="todoToday" use:staggerOnce={'today-due'}>
        {#each dueToday as task (task.id)}<TaskRow {task} />{/each}
      </ul>
    {:else if !filtering && !overdue.length}
      <!-- Once the last of the day's work is done, it says so with a little growth. -->
      <p class="empty-match all-clear" id="allClear" in:arrive><span class="all-clear-mark" aria-hidden="true"><Icon name="check" size={16} /></span>{t('today.dueNone')}</p>
    {/if}
    {#if anytime.length}
      <SectionHead id="anytimeToggle" title={t('today.anytime')} count={anytime.length} open={anytimeShown} ontoggle={() => (anytimeOpen = !anytimeShown)} />
      {#if anytimeShown}
        <ul class="panel task-list">
          {#each anytime as task (task.id)}<TaskRow {task} />{/each}
        </ul>
      {/if}
    {/if}
    {#if upcoming.length}
      <SectionHead id="weekToggle" title={t('today.upcoming')} count={upcoming.length} open={weekOpen} ontoggle={() => (weekOpen = !weekOpen)} />
      {#if weekOpen}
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
  {/if}

  {#if done.length}
    <SectionHead id="doneToggle" title={t('today.done')} count={done.length} open={doneShown} ontoggle={() => (doneOpen = !doneShown)}>
      {#snippet extra()}<span class="done-sum tabular" use:flourishOn={{ value: doneXP, play: 'pop' }}>+{n(doneXP)} XP</span>{/snippet}
    </SectionHead>
    {#if doneShown}
    <ul class="panel task-list" id="doneToday">
      {#each done as record (record.id)}
        <li class="done-row" in:arrive out:leave>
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
  {/if}

  <button type="button" class="fab" id="addTask" aria-label={t('task.new')} onclick={() => (ui.taskForm = { mode: 'create' })}><Icon name="plus" size={22} /></button>
</section>
