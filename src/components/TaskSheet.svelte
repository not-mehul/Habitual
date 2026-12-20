<script lang="ts">
  // A task's detail (style.md §8.11): what it is worth, when it falls due,
  // its checklist and its history. Edit sits in the header; Mark done is the
  // one main action, at the foot with the timer beside it; Archive is a quiet
  // line at the end. A task that has fallen due can be skipped or snoozed.
  import { play } from 'dusk-dawn/expressive';
  import { addDays, weekday } from '../domain/dates';
  import { CALENDAR_WEEKS, taskRecord } from '../domain/review';
  import { boostBlock, canSkip, canSnooze } from '../domain/engine';
  import { BASE_XP, BOOST_MULTIPLIER, maxSpeedBonus } from '../domain/progression';
  import { skillIcon } from '../domain/icons';
  import { n, shortDate, t, timeOfDay } from '../i18n';
  import { check, fail, skip, snooze, startTimer, toggleBoost } from '../lib/actions';
  import { isBossTask } from '../domain/boss';
  import { parSuggestion } from '../domain/timer';
  import { dueLabel, scheduleLabel, tierLabel, timeModeLabel } from '../lib/labels';
  import { habitual } from '../state/habitual.svelte';
  import { ui } from '../state/ui.svelte';
  import DateField from './ui/DateField.svelte';
  import Icon from './ui/Icon.svelte';
  import Sheet from './ui/Sheet.svelte';

  let { taskId }: { taskId: string } = $props();
  const task = $derived(habitual.task(taskId));
  const skill = $derived(task ? habitual.skill(task.skillId) : undefined);
  const block = $derived(task ? boostBlock(habitual.doc, task) : null);
  const record = $derived(task ? taskRecord(habitual.doc, task, habitual.now) : null);
  const lastDone = $derived(task?.lastCompletedDate ?? null);
  const close = () => (ui.taskId = null);
  const boss = $derived(task ? isBossTask(habitual.doc, task.id) : false);
  const timing = $derived(habitual.activeTimer?.taskId === taskId);
  const suggestion = $derived(task ? parSuggestion(habitual.doc, task) : null);
  const skippable = $derived(!!task && canSkip(task, habitual.today));
  const snoozable = $derived(!!task && canSnooze(task) && task.nextDueDate! <= addDays(habitual.today, 1));
  const tomorrow = $derived(addDays(habitual.today, 1));
  /** The Monday of next week (never tomorrow, which has its own choice). */
  const nextWeek = $derived.by(() => {
    const days = (8 - weekday(habitual.today)) % 7;
    return addDays(habitual.today, days <= 1 ? days + 7 : days);
  });
  let snoozing = $state(false);

  async function moveTo(date: string) {
    if (task && (await snooze(task, date))) close();
  }

  async function archive(archived: boolean) {
    if (!task) return;
    try {
      await habitual.archiveTask(task.id, archived);
      ui.notify(archived ? t('task.archived', { title: task.title }) : t('task.restored', { title: task.title }), 'info', archived ? { label: t('action.undo'), run: () => void habitual.archiveTask(task.id, false) } : undefined);
      if (archived) close();
    } catch (err) {
      fail(err);
    }
  }
</script>

{#if task}
  <Sheet title={task.title} onclose={close}>
    {#snippet actions()}
      {#if !task.isArchived}
        <button
          type="button"
          class="btn-icon"
          id="pinTask"
          aria-pressed={task.pinned}
          aria-label={t(task.pinned ? 'pin.unpin' : 'pin.pin')}
          title={t(task.pinned ? 'pin.unpin' : 'pin.pin')}
          onclick={() => void habitual.pin(task.id, !task.pinned).then(() => ui.notify(t(task.pinned ? 'pin.done' : 'pin.undone', { title: task.title }), 'info'))}
        >
          <Icon name="pin" size={20} />
        </button>
      {/if}
      <button type="button" class="btn-icon" id="editTask" aria-label={t('action.edit')} title={t('action.edit')} onclick={() => (ui.taskForm = { mode: 'edit', taskId: task.id })}>
        <Icon name="pencil" size={20} />
      </button>
    {/snippet}
    {#snippet footer()}
      {#if task.isArchived}
        <button type="button" class="btn btn-primary" id="restoreTask" onclick={() => void archive(false)}><Icon name="history" />{t('action.restore')}</button>
      {:else}
        {#if timing}
          <button type="button" class="btn btn-secondary" id="openTimer" onclick={() => ((ui.timerOpen = true), close())}><Icon name="timer" />{t('timer.on')}</button>
        {:else}
          <button type="button" class="btn btn-secondary" id="startTimer" onclick={() => (void startTimer(task), close())}><Icon name="timer" />{t('timer.start')}</button>
        {/if}
        <button
          type="button"
          class="btn btn-primary"
          id="completeTask"
          onclick={() => {
            check(task);
            close();
          }}><Icon name="check" />{t('task.markDone')}</button
        >
      {/if}
    {/snippet}
    <dl class="task-facts">
      {#if skill}
        <div><dt class="t-field-label">{t('task.skill')}</dt><dd><Icon name={skillIcon(skill.icon)} size={14} /> {skill.name}</dd></div>
      {/if}
      <div><dt class="t-field-label">{t('task.effort')}</dt><dd>{tierLabel(task.effortTier)} · {BASE_XP[task.effortTier]} XP</dd></div>
      {#if task.reminderTimes.length}<div><dt class="t-field-label">{t(task.reminderTimes.length > 1 ? 'form.reminders' : 'form.reminder')}</dt><dd id="taskReminder">{task.reminderTimes.map((time) => timeOfDay(`2026-01-01T${time}:00`)).join(', ')}</dd></div>{/if}
      <div><dt class="t-field-label">{t('task.schedule')}</dt><dd><span>{scheduleLabel(task)}</span>{#if task.nextDueDate}<span aria-hidden="true">·</span><span>{dueLabel(task.nextDueDate, habitual.today)}</span>{/if}</dd></div>
      <div>
        <dt class="t-field-label">{t('task.timeXP')}</dt>
        <dd>
          {timeModeLabel(task.timeXPConfig.enabled ? task.timeXPConfig.mode : null)}
          {#if task.timeXPConfig.enabled && task.timeXPConfig.mode === 'SPEED_BONUS'}· {t('task.par', { minutes: task.timeXPConfig.targetMinutes ?? 0, xp: maxSpeedBonus(task.effortTier) })}{/if}
          {#if task.timeXPConfig.enabled && task.timeXPConfig.mode !== 'SPEED_BONUS' && task.timeXPConfig.estimatedMinutes}· {t('task.estimate', { minutes: task.timeXPConfig.estimatedMinutes })}{/if}
        </dd>
      </div>
    </dl>
    {#if !task.isArchived && (skippable || snoozable)}
      <div class="due-actions">
        {#if skippable}
          <button type="button" class="chip" id="skipTask" onclick={() => void skip(task).then((ok) => ok && close())}><Icon name="skipForward" />{t('skip.action')}</button>
        {/if}
        {#if snoozable}
          <button type="button" class="chip" id="snoozeTask" aria-expanded={snoozing} aria-controls="snoozeOptions" onclick={() => (snoozing = !snoozing)}><Icon name="clock" />{t('snooze.action')}</button>
        {/if}
      </div>
      {#if snoozing}
        <div class="snooze-options" id="snoozeOptions" role="group" aria-label={t('snooze.title')}>
          {#if task.nextDueDate! < tomorrow}
            <button type="button" class="chip" id="snoozeTomorrow" onclick={() => void moveTo(tomorrow)}>{t('snooze.tomorrow')}</button>
          {/if}
          <button type="button" class="chip" id="snoozeNextWeek" onclick={() => void moveTo(nextWeek)}>{t('snooze.nextWeek')}</button>
          <DateField id="snoozeDate" value={null} min={task.nextDueDate! < tomorrow ? tomorrow : addDays(tomorrow, 1)} placeholder={t('snooze.pick')} onchange={(d) => void moveTo(d)} />
        </div>
      {:else if skippable}
        <p class="field-hint">{t('skip.hint')}</p>
      {/if}
    {/if}
    {#if task.timeXPConfig.enabled && task.timeXPConfig.mode === 'SPEED_BONUS'}<p class="field-hint">{t('task.speedHint')}</p>{/if}
    {#if boss}
      <div class="notice" role="status"><Icon name="swords" /><span class="notice-text"><span class="notice-title">{t('boss.thisIs')}</span><span class="notice-detail">{t('boss.thisIsDetail')}</span></span></div>
    {/if}
    {#if suggestion}
      <div class="notice is-success" role="status" id="parHint">
        <Icon name="timer" />
        <span class="notice-text">
          <span class="notice-title">{t('par.title', { minutes: suggestion })}</span>
          <span class="notice-detail">{t('par.detail')}</span>
        </span>
      </div>
      <button type="button" class="btn btn-secondary" id="tightenPar" onclick={() => void habitual.tightenPar(task.id, suggestion).then(() => ui.notify(t('par.done', { minutes: suggestion }), 'success'))}>{t('par.tighten', { minutes: suggestion })}</button>
    {/if}

    {#if task.notes}<p class="t-body-small task-notes">{task.notes}</p>{/if}

    {#if task.subTasks.length}
      <p class="t-field-label">{t('task.checklist')}</p>
      <ul class="checklist">
        {#each task.subTasks as sub (sub.id)}
          <li>
            <label class="check-row">
              <input type="checkbox" class="check" checked={sub.isCompleted} disabled={task.isArchived} onchange={(e) => (e.currentTarget.checked && play(e.currentTarget, 'pop'), void habitual.toggleSubTask(task.id, sub.id))} />
              <span>{sub.title}</span>
            </label>
          </li>
        {/each}
      </ul>
    {/if}

    {#if !task.isArchived}
      <div class="boost-row">
        <button
          type="button"
          class="chip"
          id="boostToggle"
          aria-pressed={task.isBoostedThisWeek}
          disabled={!task.isBoostedThisWeek && !!block}
          onclick={() => void toggleBoost(task)}
        >
          <Icon name="zap" />
          {task.isBoostedThisWeek ? t('boost.on') : t('boost.apply', { multiplier: BOOST_MULTIPLIER })}
        </button>
        <p class="field-hint">
          {#if task.isBoostedThisWeek}{t('boost.onHint')}
          {:else if block === 'rusty'}{t('error.rustyBoost')}
          {:else if block === 'no-boosts'}{t('error.noBoosts')}
          {:else}{t('boost.hint', { count: habitual.profile.weeklyBoosts.remaining })}{/if}
        </p>
      </div>
    {/if}

    {#if record && record.times > 0}
      <p class="t-field-label">{t('task.record')}</p>
      <dl class="hairline-grid stat-grid is-compact task-record" id="taskRecord">
        <div class="stat-tile"><dd class="tabular">{n(record.times)}</dd><dt class="t-field-label">{t('task.times')}</dt></div>
        <div class="stat-tile"><dd class="tabular">{n(record.weeksInARow)}</dd><dt class="t-field-label">{t('task.weeksInARow')}</dt></div>
        <div class="stat-tile"><dd class="tabular">{n(record.recent)}</dd><dt class="t-field-label">{t('task.last30')}</dt></div>
        {#if record.averageMinutes !== null}<div class="stat-tile"><dd class="tabular">{t('task.minutesShort', { minutes: record.averageMinutes })}</dd><dt class="t-field-label">{t('task.averageTime')}</dt></div>{/if}
        {#if record.bestMinutes !== null && task.timeXPConfig.mode === 'SPEED_BONUS'}<div class="stat-tile"><dd class="tabular">{t('task.minutesShort', { minutes: record.bestMinutes })}</dd><dt class="t-field-label">{t('task.bestTime')}</dt></div>{/if}
      </dl>
      <div class="task-calendar" role="img" aria-label={t('task.calendar', { weeks: CALENDAR_WEEKS, count: record.calendar.filter((d) => d.count > 0).length })}>
        {#each record.calendar as d (d.date)}<span class="heat-cell" class:heat-met_3={d.count > 0} class:is-future={d.count < 0}></span>{/each}
      </div>
      {#if lastDone}<p class="t-data-small task-last">{t('task.lastDone', { date: shortDate(lastDone) })}</p>{/if}
    {/if}

    {#if !task.isArchived}
      <button type="button" class="text-action is-danger" id="archiveTask" onclick={() => void archive(true)}><Icon name="archive" size={16} />{t('task.archiveLine')}</button>
    {/if}
  </Sheet>
{/if}
