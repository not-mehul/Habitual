<script lang="ts">
  // Your plan, set now and then rather than looked at every day: the Daily
  // XP Goal, Vacation Mode and the title you wear. Opened from the profile.
  import { titleInfo } from '../domain/titles';
  import { MAX_DAILY_GOAL, MIN_DAILY_GOAL } from '../domain/doc';
  import { longDate, t } from '../i18n';
  import { fail } from '../lib/actions';
  import { habitual } from '../state/habitual.svelte';
  import { ui } from '../state/ui.svelte';
  import DateField from './ui/DateField.svelte';
  import Icon from './ui/Icon.svelte';
  import SectionHead from './ui/SectionHead.svelte';
  import Sheet from './ui/Sheet.svelte';
  import Stepper from './ui/Stepper.svelte';

  let { onclose }: { onclose: () => void } = $props();
  const p = $derived(habitual.profile);
  const titles = $derived(p.unlockedTitleIds.map(titleInfo).filter((x) => !!x));

  // The goal stepper holds a draft until saved.
  let goalDraft = $state<number | null>(null);
  const goalShown = $derived(goalDraft ?? p.pendingDailyXPGoal ?? p.activeDailyXPGoal);
  async function saveGoal() {
    if (goalDraft === null) return;
    try {
      const when = await habitual.setGoal(goalDraft);
      goalDraft = null;
      ui.notify(when === 'now' ? t('goal.setNow') : t('goal.pending', { goal: habitual.profile.pendingDailyXPGoal ?? habitual.profile.activeDailyXPGoal }), 'success');
    } catch (err) {
      fail(err);
    }
  }

  let vacationStart = $state<string | null>(null);
  let vacationDays = $state(1);
  async function startVacation() {
    const start = vacationStart ?? habitual.today;
    try {
      await habitual.startVacation(start, vacationDays);
      ui.notify(t('vacation.started', { count: vacationDays }), 'success');
      vacationStart = null;
      vacationDays = 1;
    } catch (err) {
      fail(err);
    }
  }
  async function endVacation() {
    const ok = await ui.confirm({ title: t('vacation.endTitle'), message: t('vacation.endMessage'), action: t('vacation.end') });
    if (!ok) return;
    try {
      const refunded = await habitual.endVacation();
      ui.notify(t('vacation.ended', { count: refunded }), 'info');
    } catch (err) {
      fail(err);
    }
  }
</script>

<Sheet title={t('plan.title')} {onclose}>
  <SectionHead title={t('goal.title')} />
  <div class="goal-panel">
    <Stepper id="goalStepper" value={goalShown} min={MIN_DAILY_GOAL} max={MAX_DAILY_GOAL} step={25} label={t('goal.title')} unit=" XP" onchange={(v) => (goalDraft = v)} />
    <p class="field-hint">{p.firstActivityDate === null ? t('goal.hintNow') : t('goal.hintTomorrow')}</p>
    {#if p.pendingDailyXPGoal !== null && goalDraft === null}
      <p class="notice" role="status"><Icon name="clock" /><span class="notice-text"><span class="notice-title">{t('goal.pending', { goal: p.pendingDailyXPGoal })}</span></span></p>
    {/if}
    {#if goalDraft !== null && goalDraft !== (p.pendingDailyXPGoal ?? p.activeDailyXPGoal)}
      <div class="btn-row">
        <button type="button" class="btn btn-muted" onclick={() => (goalDraft = null)}>{t('action.cancel')}</button>
        <button type="button" class="btn btn-secondary" id="saveGoal" onclick={saveGoal}>{t('goal.save')}</button>
      </div>
    {/if}
  </div>

  <SectionHead title={t('vacation.title')} />
  <div class="vacation-panel">
    {#if p.vacation.isActive && p.vacation.startDate && p.vacation.endDate}
      <p class="t-body-small">{t('vacation.planned', { start: longDate(p.vacation.startDate), end: longDate(p.vacation.endDate) })}</p>
      <p class="field-hint">{t('vacation.onDetail')}</p>
      <div class="btn-row"><button type="button" class="btn btn-muted" id="endVacation" onclick={endVacation}>{t('vacation.end')}</button></div>
    {:else if p.tokens.vacationDays > 0}
      <div class="field">
        <label class="t-field-label" for="vacationStart">{t('vacation.from')}</label>
        <DateField id="vacationStart" value={vacationStart ?? habitual.today} min={habitual.today} onchange={(d) => (vacationStart = d)} />
      </div>
      <div class="field">
        <span class="t-field-label">{t('vacation.days')}</span>
        <Stepper value={vacationDays} min={1} max={p.tokens.vacationDays} label={t('vacation.days')} onchange={(v) => (vacationDays = v)} />
      </div>
      <p class="field-hint">{t('vacation.hint')}</p>
      <div class="btn-row"><button type="button" class="btn btn-secondary" id="startVacation" onclick={startVacation}>{t('vacation.start')}</button></div>
    {:else}
      <p class="t-hint">{t('vacation.none')}</p>
    {/if}
  </div>

  <SectionHead title={t('titles.title')} />
  <div class="chip-row" role="radiogroup" aria-label={t('titles.title')}>
    <button type="button" class="chip" role="radio" aria-checked={p.equippedTitleId === null} onclick={() => void habitual.equipTitle(null)}>{t('titles.none')}</button>
    {#each titles as info (info.id)}
      <button type="button" class="chip" role="radio" aria-checked={p.equippedTitleId === info.id} title={info.source} onclick={() => void habitual.equipTitle(info.id)}>{info.name}</button>
    {/each}
  </div>
  <p class="field-hint">{t('titles.hintFeats')}</p>
</Sheet>
