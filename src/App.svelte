<script lang="ts">
  import type { Snippet } from 'svelte';
  import { IconTabs, LoadingIndicator, Toast, axisStage, konami, markStuck, play, secretTaps } from 'dusk-dawn';
  import { eyebrow, t, type MessageKey } from './i18n';
  import { applyTheme } from './platform/theme';
  import { habitual } from './state/habitual.svelte';
  import { ui, type Tab } from './state/ui.svelte';
  import { cheer, hatch } from './lib/delight';
  import Icon from './components/ui/Icon.svelte';
  import Modal from './components/ui/Modal.svelte';
  import Onboarding from './components/Onboarding.svelte';
  import TodayView from './components/TodayView.svelte';
  import TasksView from './components/TasksView.svelte';
  import SkillsView from './components/SkillsView.svelte';
  import ProfileView from './components/ProfileView.svelte';
  import SettingsView from './components/SettingsView.svelte';
  import TaskSheet from './components/TaskSheet.svelte';
  import TaskForm from './components/TaskForm.svelte';
  import SkillSheet from './components/SkillSheet.svelte';
  import SkillForm from './components/SkillForm.svelte';
  import CompleteSheet from './components/CompleteSheet.svelte';
  import CatalogSheet from './components/CatalogSheet.svelte';
  import TimerChip from './components/TimerChip.svelte';
  import TimerSheet from './components/TimerSheet.svelte';
  import ReviewSheet from './components/ReviewSheet.svelte';
  import { reviewDue } from './domain/review';
  import GuideSheet from './components/GuideSheet.svelte';
  import ArtCard from './components/ArtCard.svelte';
  import IdleDock from './components/ui/IdleDock.svelte';
  import IdleTally from './components/IdleTally.svelte';

  type MainTab = Exclude<Tab, 'settings'>;
  // Today greets by the hour, and names the app only until the first task is done.
  const greeting = (now: Date): MessageKey => {
    const h = now.getHours();
    return h >= 5 && h < 12 ? 'greet.morning' : h >= 12 && h < 17 ? 'greet.afternoon' : h >= 17 && h < 22 ? 'greet.evening' : 'greet.night';
  };
  const TABS: { id: MainTab; key: MessageKey; icon: Snippet }[] = [
    { id: 'today', key: 'tabs.today', icon: todayIcon },
    { id: 'tasks', key: 'tabs.tasks', icon: tasksIcon },
    { id: 'skills', key: 'tabs.skills', icon: skillsIcon },
    { id: 'insights', key: 'tabs.insights', icon: insightsIcon },
    { id: 'profile', key: 'tabs.profile', icon: profileIcon },
  ];
  const tabs = $derived(
    TABS.map((tab) => ({
      id: tab.id,
      domId: `tab-${tab.id}`,
      controls: `view-${tab.id}`,
      label: t(tab.key),
      icon: tab.icon,
      badge: tab.id === 'today' && habitual.dueCount ? habitual.dueCount : undefined,
    })),
  );

  const tabIndex = $derived(TABS.findIndex((tab) => tab.id === ui.tab));
  $effect(() => applyTheme(habitual.settings.theme));
  // While a reveal card is up the toast waits, unseen and unexpired, so it
  // neither covers the card's buttons nor runs out its Undo behind it.
  const revealing = $derived(ui.reveals.length > 0);
  const overlayOpen = $derived(
    !!(ui.taskId || ui.skillId || ui.taskForm || ui.skillForm || ui.completing || ui.catalogOpen || ui.timerOpen) ||
      !!(ui.review || ui.guide || ui.badgesOpen || ui.detail || revealing || ui.confirmRequest || ui.picking),
  );
  $effect(() => (revealing ? ui.holdToast() : undefined));
  // As a new week begins, last week's review is offered once, on Today,
  // when nothing else is open.
  // Plain on purpose: remembering an offer must not re-run the effect.
  // eslint-disable-next-line svelte/prefer-svelte-reactivity
  const offered = new Set<string>();
  $effect(() => {
    if (habitual.status !== 'ready' || ui.tab !== 'today' || ui.review || ui.taskId || ui.taskForm || ui.completing || ui.reveals.length) return;
    const week = reviewDue(habitual.doc, habitual.now);
    if (week && !offered.has(week)) {
      offered.add(week);
      ui.review = week;
    }
  });
  // Sticky list headings sit just under the tab bar, however tall it is.
  let tabsHeight = $state(0);
  $effect(() => {
    if (tabsHeight) document.documentElement.style.setProperty('--tabs-h', `${tabsHeight}px`);
  });

  // Easter eggs (style.md §11.3). The Konami code ticks off every chore in
  // spirit; seven taps on the title spin the level badges.
  let titleWord = $state<HTMLElement>();
  $effect(() =>
    konami(() => {
      play(titleWord, 'tada');
      cheer(null, { count: 90, spread: 1.3, glyphs: ['✓'] });
      hatch('konami', t('egg.konami'));
    }),
  );
  function spinLevels() {
    play(titleWord, 'jelly');
    for (const [i, el] of [...document.querySelectorAll('.level-badge')].slice(0, 24).entries()) setTimeout(() => play(el, 'spin-once'), 40 * i);
    hatch('title', t('egg.title'));
  }
</script>

{#snippet todayIcon()}<Icon name="sunrise" size={22} />{/snippet}
{#snippet tasksIcon()}<Icon name="list" size={22} />{/snippet}
{#snippet skillsIcon()}<Icon name="award" size={22} />{/snippet}
{#snippet insightsIcon()}<Icon name="chart" size={22} />{/snippet}
{#snippet profileIcon()}<Icon name="crown" size={22} />{/snippet}

<div class="glow-layer" aria-hidden="true">
  <div class="glow glow-1"></div>
  <div class="glow glow-2"></div>
  <div class="glow glow-3"></div>
</div>

<!-- .dd-screen: what slides going to Settings and back (style.md §11.2). -->
<div class="container dd-screen">
  {#if habitual.status === 'loading'}
    <p class="visually-hidden" role="status">{t('status.loading')}</p>
  {:else if habitual.status === 'failed'}
    <p class="notice is-error" role="alert" id="storageNotice">{t('status.unavailable')}</p>
  {:else if !habitual.settings.onboarded}
    <Onboarding />
  {:else}
    {#snippet actions()}
      <button type="button" class="btn-icon" id="openSettings" aria-label={t('tabs.settings')} title={t('tabs.settings')} onclick={() => ui.go('settings')}>
        <Icon name="settings" size={20} />
      </button>
    {/snippet}

    {#if ui.tab === 'settings'}
      <header class="screen-header">
        <button type="button" class="btn-icon screen-header-back" id="settingsBack" aria-label={t('action.back')} onclick={() => ui.closeSettings()}>
          <Icon name="chevronLeft" size={22} />
        </button>
        <h1 class="screen-header-title">{t('tabs.settings')}</h1>
      </header>
    {:else if ui.tab === 'today'}
      <header class="site-header is-today">
        <div class="site-title">
          <p class="eyebrow">{eyebrow(habitual.today)}</p>
          <h1 class="t-section-heading" use:secretTaps={{ count: 7, onunlock: spinLevels }}><em class="title-word" bind:this={titleWord}>{t(greeting(habitual.now))}</em></h1>
          {#if habitual.doc.completions.length === 0}<p class="t-tagline">{t('app.tagline')}</p>{/if}
        </div>
        <div class="screen-header-actions">{@render actions()}</div>
      </header>
    {:else}
      <header class="screen-header">
        <p class="screen-header-title"><em>Habitual</em></p>
        <div class="screen-header-actions">{@render actions()}</div>
      </header>
    {/if}

    {#if ui.tab !== 'settings'}
      <nav class="app-tabs tab-bar-sticky" use:markStuck bind:clientHeight={tabsHeight}>
        <IconTabs {tabs} value={ui.tab} label={t('tabs.sections')} onselect={(id) => ui.go(id)} />
        <TimerChip />
      </nav>
    {/if}

    <main>
      {#if ui.tab === 'settings'}
        <SettingsView />
      {:else}
      <!-- Tabs slide in from the side they are on (style.md §11.2). -->
      <div use:axisStage={tabIndex}>
      {#if ui.tab === 'today'}
        <TodayView />
      {:else if ui.tab === 'tasks'}
        <TasksView />
      {:else if ui.tab === 'skills'}
        <SkillsView />
      {:else if ui.tab === 'insights'}
        {#await import('./components/InsightsView.svelte')}
          <div class="view-loading"><LoadingIndicator label={t('status.loadingInsights')} /></div>
        {:then { default: InsightsView }}
          <InsightsView />
        {/await}
      {:else if ui.tab === 'profile'}
        <ProfileView />
      {/if}
      </div>
      {/if}
    </main>

    {#if ui.taskId}<TaskSheet taskId={ui.taskId} />{/if}
    {#if ui.skillId}<SkillSheet skillId={ui.skillId} />{/if}
    {#if ui.taskForm}<TaskForm state={ui.taskForm} />{/if}
    {#if ui.skillForm}<SkillForm state={ui.skillForm} />{/if}
    {#if ui.completing}<CompleteSheet taskId={ui.completing} />{/if}
    {#if ui.catalogOpen}<CatalogSheet />{/if}
    {#if ui.timerOpen}<TimerSheet />{/if}
    {#if ui.review && !ui.reveals.length}<ReviewSheet week={ui.review} />{/if}
    {#if ui.guide}<GuideSheet section={ui.guide} />{/if}
    {#if ui.badgesOpen}{#await import('./components/BadgesSheet.svelte') then { default: BadgesSheet }}<BadgesSheet />{/await}{/if}
    {#if ui.detail}<ArtCard item={ui.detail} onclose={() => (ui.detail = null)} />{/if}
    {#if ui.reveals[0] && !ui.detail}
      {#key ui.reveals.length}
        <ArtCard item={ui.reveals[0]} reveal={{ more: ui.reveals.length - 1 }} onclose={() => (ui.reveals = ui.reveals.slice(1))} />
      {/key}
    {/if}
  {/if}
</div>

{#if ui.confirmRequest}
  {@const request = ui.confirmRequest}
  <Modal title={request.title} closeLabel={t('action.close')} onclose={() => request.resolve(false)}>
    <p class="t-body-small">{request.message}</p>
    <div class="btn-row">
      <button type="button" class="btn btn-muted" onclick={() => request.resolve(false)}>{t('action.cancel')}</button>
      <button type="button" class="btn {request.danger ? 'btn-danger' : 'btn-primary'}" id="confirmAction" onclick={() => request.resolve(true)}>
        {request.action}
      </button>
    </div>
  </Modal>
{/if}

<!-- Left alone a while, a tally to keep (style.md §11.3); never over a sheet or a running timer. -->
<IdleDock label={t('idle.label')} disabled={overlayOpen}><IdleTally /></IdleDock>

<!-- Out of the way while a reveal card is up (it would cover the card's buttons); held, not lost. -->
<Toast toast={revealing ? null : ui.toast} onpause={() => ui.pauseToast()} onresume={() => ui.resumeToast()} onaction={() => ui.actOnToast()} />
