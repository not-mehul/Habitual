<script lang="ts">
  import { Stepper } from 'dusk-dawn';
  import { SvelteSet } from 'svelte/reactivity';
  // The first run (build guide §4): which parts of life, which starter
  // tasks, and how much makes a good day. One question at a time
  // (style.md §8.7); nothing is saved until Begin.
  import { CATALOG } from '../domain/catalog';
  import { DEFAULT_DAILY_GOAL, MAX_DAILY_GOAL, MIN_DAILY_GOAL } from '../domain/doc';
  import { skillIcon } from '../domain/icons';
  import { t, type MessageKey } from '../i18n';
  import { fail } from '../lib/actions';
  import { cheer } from '../lib/delight';
  import { habitual } from '../state/habitual.svelte';
  import CatalogPicker from './CatalogPicker.svelte';
  import Icon from './ui/Icon.svelte';

  let step = $state(0);
  let domains = $state<string[]>([]);
  let selected = $state(new Set<string>());
  let goal = $state(DEFAULT_DAILY_GOAL);
  const GOALS: { xp: number; key: MessageKey }[] = [
    { xp: 75, key: 'onboard.goalLight' },
    { xp: 150, key: 'onboard.goalSteady' },
    { xp: 250, key: 'onboard.goalFull' },
    { xp: 400, key: 'onboard.goalAmbitious' },
  ];
  const QUESTIONS: MessageKey[] = ['onboard.domainsQ', 'onboard.tasksQ', 'onboard.goalQ'];

  function toggleDomain(key: string) {
    const on = domains.includes(key);
    domains = on ? domains.filter((d) => d !== key) : [...domains, key];
    // A chosen domain starts with all its tasks picked; dropping it drops them.
    const next = new SvelteSet(selected);
    for (const task of CATALOG.find((d) => d.key === key)?.tasks ?? []) {
      if (on) next.delete(task.key);
      else next.add(task.key);
    }
    selected = next;
  }

  async function begin() {
    try {
      await habitual.finishOnboarding([...selected], goal);
      cheer();
    } catch (err) {
      fail(err);
    }
  }
</script>

<section class="onboarding" aria-labelledby="onboardQuestion">
  <header class="site-header">
    <div class="site-title">
      <p class="eyebrow">{t('onboard.eyebrow')}</p>
      <h1 class="t-page-title"><em>Habitual</em></h1>
      <p class="t-tagline">{t('app.tagline')}</p>
    </div>
  </header>

  <div class="step-rail" aria-hidden="true">
    {#each QUESTIONS as q, i (q)}
      <button type="button" class="step-seg" class:is-done={i <= step} tabindex="-1" onclick={() => i < step && (step = i)} aria-label={t(q)}></button>
    {/each}
  </div>
  <h2 class="t-sheet-question" id="onboardQuestion">{t(QUESTIONS[step]!)}</h2>

  {#if step === 0}
    <p class="t-hint">{t('onboard.domainsHint')}</p>
    <div class="choice-grid" role="group" aria-label={t('onboard.domainsQ')}>
      {#each CATALOG as d (d.key)}
        <button type="button" class="choice-card" aria-pressed={domains.includes(d.key)} data-domain={d.key} onclick={() => toggleDomain(d.key)}>
          <Icon name={skillIcon(d.icon)} size={20} />
          <span class="choice-card-title">{d.name}</span>
          <span class="choice-card-text">{t('onboard.domainHint', { count: d.tasks.length, days: d.freshnessDays })}</span>
        </button>
      {/each}
    </div>
  {:else if step === 1}
    <p class="t-hint">{t('onboard.tasksHint')}</p>
    <CatalogPicker {domains} {selected} onchange={(s) => (selected = s)} />
  {:else}
    <div class="choice-grid" role="radiogroup" aria-label={t('onboard.goalQ')}>
      {#each GOALS as g (g.xp)}
        <button type="button" class="choice-card" role="radio" aria-checked={goal === g.xp} onclick={() => (goal = g.xp)}>
          <span class="choice-card-title">{g.xp} XP</span>
          <span class="choice-card-text">{t(g.key)}</span>
        </button>
      {/each}
    </div>
    <div class="field">
      <span class="t-field-label">{t('onboard.goalExact')}</span>
      <Stepper id="goalStepper" value={goal} min={MIN_DAILY_GOAL} max={MAX_DAILY_GOAL} step={25} label={t('goal.title')} unit="XP" onchange={(v) => (goal = v)} />
      <p class="field-hint">{t('onboard.goalHint')}</p>
    </div>
  {/if}

  <p class="t-hint onboard-foot"><em>{t('about.privateTerm')}</em> {t('about.private')}</p>

  <!-- The way forward stays in reach however long the list: dusk-dawn's docked action bar. -->
  <div class="action-bar onboard-bar">
    {#if step === 0}
      <button type="button" class="btn btn-muted" id="startEmpty" onclick={() => ((domains = []), (selected = new Set()), (step = 2))}>{t('onboard.skip')}</button>
    {:else}
      <button type="button" class="btn btn-muted" onclick={() => (step -= 1)}>{t('action.back')}</button>
    {/if}
    <span class="action-bar-summary t-data-small" aria-live="polite">
      {#if step === 0}{t('onboard.areas', { count: domains.length })}{:else if step === 1}{t('onboard.picked', { count: selected.size })}{/if}
    </span>
    {#if step < 2}
      <button type="button" class="btn btn-primary" id="stepNext" disabled={step === 0 && domains.length === 0} onclick={() => (step += 1)}>{t('action.next')}</button>
    {:else}
      <button type="button" class="btn btn-primary" id="beginButton" onclick={begin}>{selected.size ? t('onboard.begin', { count: selected.size }) : t('onboard.beginEmpty')}</button>
    {/if}
  </div>
</section>
