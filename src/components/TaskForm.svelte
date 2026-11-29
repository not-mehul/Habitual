<script lang="ts">
  import { untrack } from 'svelte';
  // Making a task is a step flow, one question at a time (style.md §8.7);
  // editing one is a single form with the same fields.
  import { Select, TimeField } from 'dusk-dawn';
  import { localDate } from '../domain/dates';
  import { newId } from '../domain/doc';
  import type { TaskInput } from '../domain/engine';
  import { BASE_XP, maxSpeedBonus } from '../domain/progression';
  import type { EffortTier, FixedRule, ScheduleMode, SubTask, TimeXPMode } from '../domain/types';
  import { ordinal, t, weekdayLong, weekdayShort, type MessageKey } from '../i18n';
  import { fail } from '../lib/actions';
  import { TIERS, tierLabel } from '../lib/labels';
  import { habitual } from '../state/habitual.svelte';
  import { ui, type TaskFormState } from '../state/ui.svelte';
  import DateField from './ui/DateField.svelte';
  import Icon from './ui/Icon.svelte';
  import Sheet from './ui/Sheet.svelte';
  import Stepper from './ui/Stepper.svelte';

  let { state: formState }: { state: TaskFormState } = $props();
  // The form is opened for one task or skill, and keeps its answers while open.
  const form = untrack(() => formState);
  const editing = form.mode === 'edit' ? habitual.task(form.taskId) : undefined;
  const today = localDate(new Date());

  // ---------- the answers ----------
  let title = $state(editing?.title ?? '');
  let skillId = $state(editing?.skillId ?? (form.mode === 'create' ? form.skillId : undefined) ?? habitual.skills[0]?.id ?? '');
  let tier = $state<EffortTier>(editing?.effortTier ?? 'EASY');
  let mode = $state<ScheduleMode>(editing?.scheduleMode ?? 'ROLLING');
  const er = editing?.scheduleRule;
  let fixedKind = $state<FixedRule['kind']>(er && er.kind !== 'rolling' ? er.kind : 'weekdays');
  let weekdays = $state<number[]>(er?.kind === 'weekdays' ? [...er.days] : [6]);
  let weeksInterval = $state(er?.kind === 'weeks' ? er.interval : 2);
  let weeksDay = $state(er?.kind === 'weeks' ? er.day : 6);
  let monthDay = $state(er?.kind === 'monthly' ? er.day : 1);
  let monthInterval = $state(er?.kind === 'monthly' ? er.interval : 1);
  let rollingDays = $state(er?.kind === 'rolling' ? er.days : 7);
  let startDate = $state<string | null>(editing && (editing.scheduleMode === 'ROLLING' || editing.scheduleMode === 'ONE_OFF') ? editing.nextDueDate : null);
  const et = editing?.timeXPConfig;
  let timeMode = $state<TimeXPMode | 'NONE'>(et?.enabled ? et.mode : 'NONE');
  let estimate = $state(et?.estimatedMinutes ?? 15);
  let target = $state(et?.targetMinutes ?? 10);
  let notes = $state(editing?.notes ?? '');
  let subTasks = $state<SubTask[]>(editing ? editing.subTasks.map((s) => ({ ...s })) : []);
  let newSub = $state('');
  let reminder = $state<string | null>(editing?.reminderTime ?? null);

  const MODES: { id: ScheduleMode; key: MessageKey; hint: MessageKey }[] = [
    { id: 'ROLLING', key: 'mode.rolling', hint: 'mode.rollingHint' },
    { id: 'FIXED', key: 'mode.fixed', hint: 'mode.fixedHint' },
    { id: 'REPEATABLE_ANYTIME', key: 'mode.anytime', hint: 'mode.anytimeHint' },
    { id: 'ONE_OFF', key: 'mode.oneOff', hint: 'mode.oneOffHint' },
  ];
  const TIER_HINT: Record<EffortTier, MessageKey> = { EASY: 'tier.easyHint', MEDIUM: 'tier.mediumHint', HARD: 'tier.hardHint' };
  const TIMES: { id: TimeXPMode | 'NONE'; key: MessageKey; hint: MessageKey }[] = [
    { id: 'NONE', key: 'time.none', hint: 'time.noneHint' },
    { id: 'DURATION_ADDITIVE', key: 'time.additive', hint: 'time.additiveHint' },
    { id: 'DURATION_ONLY', key: 'time.only', hint: 'time.onlyHint' },
    { id: 'SPEED_BONUS', key: 'time.speed', hint: 'time.speedHint' },
  ];
  const FIXED_KINDS: { id: FixedRule['kind']; key: MessageKey }[] = [
    { id: 'daily', key: 'fixed.daily' },
    { id: 'weekdays', key: 'fixed.weekdays' },
    { id: 'weeks', key: 'fixed.weeks' },
    { id: 'monthly', key: 'fixed.monthly' },
  ];
  const MONTH_INTERVALS: { id: number; key: MessageKey }[] = [
    { id: 1, key: 'fixed.everyMonth' },
    { id: 3, key: 'fixed.quarterly' },
    { id: 12, key: 'fixed.yearly' },
  ];
  const WEEK_ORDER = [1, 2, 3, 4, 5, 6, 0];

  const skillOptions = $derived(habitual.skills.map((s) => ({ value: s.id, label: s.name })));

  function input(): TaskInput {
    let scheduleRule: TaskInput['scheduleRule'] = null;
    if (mode === 'ROLLING') scheduleRule = { kind: 'rolling', days: rollingDays };
    if (mode === 'FIXED') {
      if (fixedKind === 'daily') scheduleRule = { kind: 'daily' };
      else if (fixedKind === 'weekdays') scheduleRule = { kind: 'weekdays', days: [...weekdays].sort() };
      else if (fixedKind === 'weeks') scheduleRule = { kind: 'weeks', interval: weeksInterval, day: weeksDay, anchor: er?.kind === 'weeks' ? er.anchor : today };
      else scheduleRule = { kind: 'monthly', day: monthDay, interval: monthInterval, anchor: er?.kind === 'monthly' && er.interval === monthInterval ? er.anchor : today };
    }
    return {
      skillId,
      title,
      notes,
      effortTier: tier,
      timeXPConfig: {
        enabled: timeMode !== 'NONE',
        mode: timeMode === 'NONE' ? 'DURATION_ADDITIVE' : timeMode,
        estimatedMinutes: timeMode === 'NONE' ? (et?.estimatedMinutes ?? null) : timeMode === 'SPEED_BONUS' ? target : estimate,
        targetMinutes: timeMode === 'SPEED_BONUS' ? target : (et?.targetMinutes ?? null),
      },
      scheduleMode: mode,
      scheduleRule,
      startDate: mode === 'ROLLING' || mode === 'ONE_OFF' ? startDate : null,
      subTasks,
      reminderTime: reminder,
    };
  }

  // ---------- the steps ----------
  const STEPS = ['what', 'effort', 'schedule', 'time', 'details'] as const;
  type Step = (typeof STEPS)[number];
  let step = $state(0);
  const STEP_TITLE: Record<Step, MessageKey> = {
    what: 'form.whatQ',
    effort: 'form.effortQ',
    schedule: 'form.scheduleQ',
    time: 'form.timeQ',
    details: 'form.detailsQ',
  };
  const valid = $derived(title.trim().length > 0 && !!skillId && (mode !== 'FIXED' || fixedKind !== 'weekdays' || weekdays.length > 0));
  const stepValid = (s: Step) => (s === 'what' ? title.trim().length > 0 && !!skillId : s === 'schedule' ? mode !== 'FIXED' || fixedKind !== 'weekdays' || weekdays.length > 0 : true);
  const close = () => (ui.taskForm = null);

  async function save() {
    if (!valid) return;
    try {
      if (editing) {
        await habitual.updateTask(editing.id, input());
        ui.notify(t('task.saved'), 'success');
      } else {
        await habitual.createTask(input());
        ui.notify(t('task.created', { title: title.trim() }), 'success');
      }
      close();
    } catch (err) {
      fail(err);
    }
  }

  function addSub() {
    const text = newSub.trim();
    if (!text) return;
    subTasks = [...subTasks, { id: newId(), title: text, isCompleted: false }];
    newSub = '';
  }
  function moveSub(i: number, by: number) {
    const j = i + by;
    if (j < 0 || j >= subTasks.length) return;
    const next = [...subTasks];
    [next[i], next[j]] = [next[j]!, next[i]!];
    subTasks = next;
  }
  // A skill made from this form becomes its skill.
  $effect(() => {
    if (ui.newSkillId) {
      skillId = ui.newSkillId;
      ui.newSkillId = null;
    }
  });
  const toggleDay = (d: number) => (weekdays = weekdays.includes(d) ? weekdays.filter((x) => x !== d) : [...weekdays, d]);
</script>

{#snippet whatStep()}
  <div class="field">
    <label class="t-field-label" for="taskTitle">{t('form.title')}</label>
    <input class="input" id="taskTitle" bind:value={title} maxlength="120" enterkeyhint="next" placeholder={t('form.titlePlaceholder')} />
  </div>
  <div class="field">
    <span class="t-field-label" id="taskSkillLabel">{t('task.skill')}</span>
    {#if skillOptions.length}
      <Select id="taskSkill" labelledby="taskSkillLabel" value={skillId} options={skillOptions} onchange={(v) => (skillId = v)} />
    {:else}
      <p class="field-hint">{t('form.noSkills')}</p>
    {/if}
    <button type="button" class="btn btn-muted" onclick={() => (ui.skillForm = { mode: 'create' })}>{t('skill.new')}</button>
  </div>
{/snippet}

{#snippet effortStep()}
  <div class="choice-grid" role="radiogroup" aria-label={t('task.effort')}>
    {#each TIERS as id (id)}
      <button type="button" class="choice-card" role="radio" aria-checked={tier === id} data-tier={id} onclick={() => (tier = id)}>
        <span class="choice-word">{tierLabel(id)} <span class="t-data-small">{BASE_XP[id]} XP</span></span>
        <span class="choice-hint">{t(TIER_HINT[id])}</span>
      </button>
    {/each}
  </div>
{/snippet}

{#snippet scheduleStep()}
  <div class="choice-grid" role="radiogroup" aria-label={t('task.schedule')}>
    {#each MODES as m (m.id)}
      <button type="button" class="choice-card" role="radio" aria-checked={mode === m.id} data-mode={m.id} onclick={() => (mode = m.id)}>
        <span class="choice-word">{t(m.key)}</span>
        <span class="choice-hint">{t(m.hint)}</span>
      </button>
    {/each}
  </div>
  {#if mode === 'ROLLING'}
    <div class="field">
      <span class="t-field-label">{t('form.everyDays')}</span>
      <Stepper id="rollingDays" value={rollingDays} min={1} max={365} label={t('form.everyDays')} unit={' ' + t('unit.days')} onchange={(v) => (rollingDays = v)} />
    </div>
    <div class="field">
      <label class="t-field-label" for="startDate">{t('form.nextDue')}</label>
      <DateField id="startDate" value={startDate ?? today} min={today} onchange={(d) => (startDate = d)} />
    </div>
  {:else if mode === 'FIXED'}
    <div class="segmented" role="radiogroup" aria-label={t('mode.fixed')}>
      {#each FIXED_KINDS as k (k.id)}
        <button type="button" role="radio" aria-checked={fixedKind === k.id} onclick={() => (fixedKind = k.id)}>{t(k.key)}</button>
      {/each}
    </div>
    {#if fixedKind === 'weekdays'}
      <div class="chip-row weekday-row" role="group" aria-label={t('fixed.weekdays')}>
        {#each WEEK_ORDER as d (d)}
          <button type="button" class="chip" aria-pressed={weekdays.includes(d)} aria-label={weekdayLong(d)} onclick={() => toggleDay(d)}>{weekdayShort(d)}</button>
        {/each}
      </div>
      {#if weekdays.length === 0}<p class="field-error">{t('form.pickADay')}</p>{/if}
    {:else if fixedKind === 'weeks'}
      <div class="field">
        <span class="t-field-label">{t('form.everyWeeks')}</span>
        <Stepper value={weeksInterval} min={1} max={52} label={t('form.everyWeeks')} unit={' ' + t('unit.weeks')} onchange={(v) => (weeksInterval = v)} />
      </div>
      <div class="chip-row weekday-row" role="radiogroup" aria-label={t('form.onDay')}>
        {#each WEEK_ORDER as d (d)}
          <button type="button" class="chip" role="radio" aria-checked={weeksDay === d} aria-label={weekdayLong(d)} onclick={() => (weeksDay = d)}>{weekdayShort(d)}</button>
        {/each}
      </div>
    {:else if fixedKind === 'monthly'}
      <div class="segmented" role="radiogroup" aria-label={t('fixed.monthly')}>
        {#each MONTH_INTERVALS as m (m.id)}
          <button type="button" role="radio" aria-checked={monthInterval === m.id} onclick={() => (monthInterval = m.id)}>{t(m.key)}</button>
        {/each}
      </div>
      <div class="field">
        <span class="t-field-label">{t('form.dayOfMonth')}</span>
        <Stepper value={monthDay} min={1} max={31} label={t('form.dayOfMonth')} onchange={(v) => (monthDay = v)} />
        <p class="field-hint">{monthDay >= 29 ? t('form.monthEndHint') : t('form.onTheDay', { day: ordinal(monthDay) })}</p>
      </div>
    {/if}
  {:else if mode === 'ONE_OFF'}
    <div class="field">
      <label class="t-field-label" for="startDate">{t('form.dueBy')}</label>
      <DateField id="startDate" value={startDate} min={today} placeholder={t('form.noDate')} onchange={(d) => (startDate = d)} />
      {#if startDate}<button type="button" class="btn btn-muted" onclick={() => (startDate = null)}>{t('form.clearDate')}</button>{/if}
    </div>
  {/if}
{/snippet}

{#snippet timeStep()}
  <div class="choice-grid" role="radiogroup" aria-label={t('task.timeXP')}>
    {#each TIMES as m (m.id)}
      <button type="button" class="choice-card" role="radio" aria-checked={timeMode === m.id} data-time={m.id} onclick={() => (timeMode = m.id)}>
        <span class="choice-word">{t(m.key)}</span>
        <span class="choice-hint">{t(m.hint)}</span>
      </button>
    {/each}
  </div>
  {#if timeMode === 'DURATION_ADDITIVE' || timeMode === 'DURATION_ONLY'}
    <div class="field">
      <span class="t-field-label">{t('form.estimate')}</span>
      <Stepper value={estimate} min={1} max={180} step={5} label={t('form.estimate')} unit=" min" onchange={(v) => (estimate = v)} />
      <p class="field-hint">{t('form.estimateHint')}</p>
    </div>
  {:else if timeMode === 'SPEED_BONUS'}
    <div class="field">
      <span class="t-field-label">{t('form.par')}</span>
      <Stepper value={target} min={2} max={180} label={t('form.par')} unit=" min" onchange={(v) => (target = v)} />
      <p class="field-hint">{t('form.parHint', { xp: maxSpeedBonus(tier) })}</p>
    </div>
  {/if}
{/snippet}

{#snippet detailsStep()}
  <div class="field">
    <span class="t-field-label">{t('task.checklist')}</span>
    {#if subTasks.length}
      <ul class="sub-editor">
        {#each subTasks as sub, i (sub.id)}
          <li>
            <input class="input" bind:value={sub.title} aria-label={t('form.subTask', { n: i + 1 })} />
            <button type="button" class="btn-icon" aria-label={t('action.moveUp')} disabled={i === 0} onclick={() => moveSub(i, -1)}><Icon name="arrowUp" /></button>
            <button type="button" class="btn-icon" aria-label={t('action.moveDown')} disabled={i === subTasks.length - 1} onclick={() => moveSub(i, 1)}><Icon name="arrowDown" /></button>
            <button type="button" class="btn-icon" aria-label={t('action.remove')} onclick={() => (subTasks = subTasks.filter((s) => s.id !== sub.id))}><Icon name="x" /></button>
          </li>
        {/each}
      </ul>
    {/if}
    <div class="sub-add">
      <input
        class="input"
        id="newSubTask"
        bind:value={newSub}
        placeholder={t('form.subPlaceholder')}
        enterkeyhint="done"
        onkeydown={(e) => {
          if (e.key === 'Enter') {
            e.preventDefault();
            addSub();
          }
        }}
      />
      <button type="button" class="btn btn-muted" disabled={!newSub.trim()} onclick={addSub}>{t('action.add')}</button>
    </div>
  </div>
  {#if mode !== 'REPEATABLE_ANYTIME'}
    <div class="field">
      <span class="t-field-label" id="reminderLabel">{t('form.reminder')}</span>
      {#if reminder}
        <div class="sub-add">
          <TimeField id="reminderTime" value={reminder} label={t('form.reminder')} onchange={(v: string) => (reminder = v)} />
          <button type="button" class="btn btn-muted" onclick={() => (reminder = null)}>{t('action.remove')}</button>
        </div>
      {:else}
        <button type="button" class="btn btn-muted" id="addReminder" onclick={() => (reminder = '09:00')}>{t('form.addReminder')}</button>
      {/if}
      <p class="field-hint">{t('form.reminderHint')}</p>
    </div>
  {/if}
  <div class="field">
    <label class="t-field-label" for="taskNotes">{t('form.notes')}</label>
    <textarea class="textarea" id="taskNotes" bind:value={notes} rows="3" placeholder={t('form.notesPlaceholder')}></textarea>
  </div>
{/snippet}

{#snippet stepBody(s: Step)}
  {#if s === 'what'}{@render whatStep()}
  {:else if s === 'effort'}{@render effortStep()}
  {:else if s === 'schedule'}{@render scheduleStep()}
  {:else if s === 'time'}{@render timeStep()}
  {:else}{@render detailsStep()}{/if}
{/snippet}

<Sheet title={editing ? t('task.edit') : t('task.new')} onclose={close}>
  {#if editing}
    <form
      class="task-form"
      onsubmit={(e) => {
        e.preventDefault();
        void save();
      }}
    >
      {#each STEPS as s (s)}
        <section class="form-section">
          <h3 class="t-field-label form-section-head">{t(STEP_TITLE[s])}</h3>
          {@render stepBody(s)}
        </section>
      {/each}
      <div class="btn-row">
        <button type="button" class="btn btn-muted" onclick={close}>{t('action.cancel')}</button>
        <button type="submit" class="btn btn-primary" id="saveTask" disabled={!valid}>{t('task.save')}</button>
      </div>
    </form>
  {:else}
    <div class="step-rail" aria-hidden="true">
      {#each STEPS as s, i (s)}
        <button type="button" class="step-seg" class:is-done={i <= step} tabindex="-1" onclick={() => i < step && (step = i)} aria-label={t(STEP_TITLE[s])}></button>
      {/each}
    </div>
    <h3 class="t-sheet-question" id="stepQuestion">{t(STEP_TITLE[STEPS[step]!])}</h3>
    {@render stepBody(STEPS[step]!)}
    <div class="btn-row step-footer">
      {#if step === 0}
        <button type="button" class="btn btn-muted" onclick={close}>{t('action.cancel')}</button>
      {:else}
        <button type="button" class="btn btn-muted" onclick={() => (step -= 1)}>{t('action.back')}</button>
      {/if}
      {#if step < STEPS.length - 1}
        <button type="button" class="btn btn-primary" id="stepNext" disabled={!stepValid(STEPS[step]!)} onclick={() => (step += 1)}>{t('action.next')}</button>
      {:else}
        <button type="button" class="btn btn-primary" id="saveTask" disabled={!valid} onclick={() => void save()}>{t('task.save')}</button>
      {/if}
    </div>
  {/if}
</Sheet>
