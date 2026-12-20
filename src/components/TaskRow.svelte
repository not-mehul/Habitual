<script lang="ts">
  // One task in a list (style.md §7.2, a row): the check button acts in
  // place; the rest of the row opens the task. Below the title, one line:
  // the skill's icon (its name for screen readers), a pill for Hard work,
  // and when it is due or how it repeats.
  import type { Task } from '../domain/types';
  import { dueLabel, scheduleLabel, tierLabel } from '../lib/labels';
  import { check } from '../lib/actions';
  import { habitual } from '../state/habitual.svelte';
  import { ui } from '../state/ui.svelte';
  import { t } from '../i18n';
  import { isOverdue } from '../domain/schedule';
  import Icon from './ui/Icon.svelte';
  import { skillIcon } from '../domain/icons';
  import { isBossTask } from '../domain/boss';
  import { arrive, leave } from '../lib/motion';

  interface Props {
    task: Task;
    /** Show the due date rather than the schedule. */
    showDue?: boolean;
    /** Off where the list is already grouped by skill. */
    showSkill?: boolean;
  }

  let { task, showDue = false, showSkill = true }: Props = $props();
  const skill = $derived(habitual.skill(task.skillId));
  const overdue = $derived(isOverdue(task, habitual.today));
  let button = $state<HTMLButtonElement>();
</script>

<li class="task-row" data-task={task.id} in:arrive out:leave>
  <button
    type="button"
    class="task-check"
    bind:this={button}
    aria-label={t('task.complete', { title: task.title })}
    onclick={() => check(task, button)}
  >
    <Icon name="check" size={18} />
  </button>
  <button type="button" class="task-main dd-pressable" onclick={() => (ui.taskId = task.id)}>
    <span class="task-title">{#if task.pinned}<Icon name="pin" size={14} class="task-pin" /><span class="visually-hidden">{t('pin.pinned')}</span>{/if}{task.title}</span>
    <span class="task-meta">
      {#if skill && showSkill}<span class="task-skill" title={skill.name}><Icon name={skillIcon(skill.icon)} size={14} /><span class="visually-hidden">{skill.name}</span></span>{/if}
      {#if task.effortTier === 'HARD'}<span class="tier-pill">{tierLabel(task.effortTier)}</span>{/if}
      <span class="task-when" class:is-overdue={overdue}>{showDue && task.nextDueDate ? dueLabel(task.nextDueDate, habitual.today) : scheduleLabel(task)}</span>
    </span>
  </button>
  <span class="task-flags">
    {#if isBossTask(habitual.doc, task.id)}<span class="chip-status is-boss"><Icon name="swords" size={12} />{t('boss.short')}</span>{/if}
    {#if habitual.activeTimer?.taskId === task.id}<span class="chip-status is-active"><Icon name="timer" size={12} />{t('timer.on')}</span>{/if}
    {#if task.isBoostedThisWeek}<span class="chip-status is-active" title={t('boost.on')}><Icon name="zap" size={12} />{t('boost.short')}</span>{/if}
    {#if skill?.rustStatus === 'RUSTY'}<span class="chip-status is-rusty">{t('rust.rusty')}</span>{/if}
    {#if task.subTasks.length}<span class="t-data-small">{task.subTasks.filter((s) => s.isCompleted).length}/{task.subTasks.length}</span>{/if}
  </span>
</li>
