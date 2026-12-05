<script lang="ts">
  // Step 3: one of the four schedules, and its rule.
  import type { FixedRule, ScheduleMode } from '../../domain/types';
  import { ordinal, t, weekdayLong, weekdayShort, type MessageKey } from '../../i18n';
  import DateField from '../ui/DateField.svelte';
  import Stepper from '../ui/Stepper.svelte';
  import type { TaskDraft } from './draft.svelte';

  let { draft }: { draft: TaskDraft } = $props();
  const MODES: { id: ScheduleMode; key: MessageKey; hint: MessageKey }[] = [
    { id: 'ROLLING', key: 'mode.rolling', hint: 'mode.rollingHint' },
    { id: 'FIXED', key: 'mode.fixed', hint: 'mode.fixedHint' },
    { id: 'REPEATABLE_ANYTIME', key: 'mode.anytime', hint: 'mode.anytimeHint' },
    { id: 'ONE_OFF', key: 'mode.oneOff', hint: 'mode.oneOffHint' },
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
</script>

<div class="choice-grid" role="radiogroup" aria-label={t('task.schedule')}>
  {#each MODES as m (m.id)}
    <button type="button" class="choice-card" role="radio" aria-checked={draft.mode === m.id} data-mode={m.id} onclick={() => (draft.mode = m.id)}>
      <span class="choice-word">{t(m.key)}</span>
      <span class="choice-hint">{t(m.hint)}</span>
    </button>
  {/each}
</div>
{#if draft.mode === 'ROLLING'}
  <div class="field">
    <span class="t-field-label">{t('form.everyDays')}</span>
    <Stepper id="rollingDays" value={draft.rollingDays} min={1} max={365} label={t('form.everyDays')} unit={' ' + t('unit.days')} onchange={(v) => (draft.rollingDays = v)} />
  </div>
  <div class="field">
    <label class="t-field-label" for="startDate">{t('form.nextDue')}</label>
    <DateField id="startDate" value={draft.startDate ?? draft.today} min={draft.today} onchange={(d) => (draft.startDate = d)} />
  </div>
{:else if draft.mode === 'FIXED'}
  <div class="segmented" role="radiogroup" aria-label={t('mode.fixed')}>
    {#each FIXED_KINDS as k (k.id)}
      <button type="button" role="radio" aria-checked={draft.fixedKind === k.id} onclick={() => (draft.fixedKind = k.id)}>{t(k.key)}</button>
    {/each}
  </div>
  {#if draft.fixedKind === 'weekdays'}
    <div class="chip-row weekday-row" role="group" aria-label={t('fixed.weekdays')}>
      {#each WEEK_ORDER as d (d)}
        <button type="button" class="chip" aria-pressed={draft.weekdays.includes(d)} aria-label={weekdayLong(d)} onclick={() => draft.toggleDay(d)}>{weekdayShort(d)}</button>
      {/each}
    </div>
    {#if draft.weekdays.length === 0}<p class="field-error">{t('form.pickADay')}</p>{/if}
  {:else if draft.fixedKind === 'weeks'}
    <div class="field">
      <span class="t-field-label">{t('form.everyWeeks')}</span>
      <Stepper value={draft.weeksInterval} min={1} max={52} label={t('form.everyWeeks')} unit={' ' + t('unit.weeks')} onchange={(v) => (draft.weeksInterval = v)} />
    </div>
    <div class="chip-row weekday-row" role="radiogroup" aria-label={t('form.onDay')}>
      {#each WEEK_ORDER as d (d)}
        <button type="button" class="chip" role="radio" aria-checked={draft.weeksDay === d} aria-label={weekdayLong(d)} onclick={() => (draft.weeksDay = d)}>{weekdayShort(d)}</button>
      {/each}
    </div>
  {:else if draft.fixedKind === 'monthly'}
    <div class="segmented" role="radiogroup" aria-label={t('fixed.monthly')}>
      {#each MONTH_INTERVALS as m (m.id)}
        <button type="button" role="radio" aria-checked={draft.monthInterval === m.id} onclick={() => (draft.monthInterval = m.id)}>{t(m.key)}</button>
      {/each}
    </div>
    <div class="field">
      <span class="t-field-label">{t('form.dayOfMonth')}</span>
      <Stepper value={draft.monthDay} min={1} max={31} label={t('form.dayOfMonth')} onchange={(v) => (draft.monthDay = v)} />
      <p class="field-hint">{draft.monthDay >= 29 ? t('form.monthEndHint') : t('form.onTheDay', { day: ordinal(draft.monthDay) })}</p>
    </div>
  {/if}
{:else if draft.mode === 'ONE_OFF'}
  <div class="field">
    <label class="t-field-label" for="startDate">{t('form.dueBy')}</label>
    <DateField id="startDate" value={draft.startDate} min={draft.today} placeholder={t('form.noDate')} onchange={(d) => (draft.startDate = d)} />
    {#if draft.startDate}<button type="button" class="btn btn-muted" onclick={() => (draft.startDate = null)}>{t('form.clearDate')}</button>{/if}
  </div>
{/if}
