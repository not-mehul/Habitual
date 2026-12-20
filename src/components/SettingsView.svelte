<script lang="ts">
  // Settings (style.md §8.17): appearance, your data, about.
  import type { ThemeSetting } from '../domain/types';
  import { CATALOG_TASK_COUNT } from '../domain/catalog';
  import { t, type MessageKey } from '../i18n';
  import { EGGS, eggsFound } from '../lib/delight';
  import { habitual } from '../state/habitual.svelte';
  import { ui } from '../state/ui.svelte';
  import Icon from './ui/Icon.svelte';
  import BackupSection from './BackupSection.svelte';
  import { Select, Switch, TimeField, reveal } from 'dusk-dawn';
  import { haptics, setHaptics } from '../state/haptics.svelte';
  import { MAX_DAY_END } from '../domain/dates';
  import { timeOfDay } from '../i18n';
  import type { NotificationToggles } from '../domain/types';
  import { askPermission, permission, type Permission } from '../platform/notifications';

  const settings = $derived(habitual.settings);
  const toggles = $derived(settings.notificationToggles);
  let access = $state<Permission>('unavailable');
  $effect(() => {
    void permission().then((p) => (access = p));
  });
  async function allow() {
    access = await askPermission();
    if (access === 'granted') ui.notify(t('notify.allowed'), 'success');
  }
  function toggle(key: keyof NotificationToggles, value: boolean) {
    void habitual.updateSettings({ notificationToggles: { ...toggles, [key]: value } });
    if (value && access === 'prompt') void allow();
  }

  /** Midnight, then each hour up to the latest a day may run on to. */
  const DAY_ENDS = Array.from({ length: MAX_DAY_END + 1 }, (_, h) => ({
    value: h,
    label: h === 0 ? t('settings.midnight') : timeOfDay(`2026-01-01T0${h}:00:00`),
  }));

  const THEMES: { id: ThemeSetting; key: MessageKey }[] = [
    { id: 'system', key: 'settings.system' },
    { id: 'dark', key: 'settings.dusk' },
    { id: 'light', key: 'settings.dawn' },
  ];
</script>

<section class="settings" id="view-settings">
  <h2 class="t-section-label">{t('settings.appearance')}</h2>
  <div class="panel settings-group">
    <div class="settings-row">
      <span class="settings-row-text"><span class="settings-row-title">{t('settings.theme')}</span></span>
      <div class="segmented" role="radiogroup" aria-label={t('settings.theme')}>
        {#each THEMES as theme (theme.id)}
          <button type="button" role="radio" aria-checked={habitual.settings.theme === theme.id} onclick={(e) => void reveal(e.currentTarget, () => habitual.updateSettings({ theme: theme.id }))}>{t(theme.key)}</button>
        {/each}
      </div>
    </div>
    <Switch id="switchHaptics" checked={haptics.on} label={t('settings.haptics')} hint={t('settings.hapticsHint')} onchange={setHaptics} />
  </div>

  <h2 class="t-section-label">{t('settings.habitual')}</h2>
  <div class="panel settings-group">
    <button type="button" class="settings-row" onclick={() => (ui.catalogOpen = true)}>
      <span class="settings-row-icon"><Icon name="list" /></span>
      <span class="settings-row-text"><span class="settings-row-title">{t('catalog.open')}</span><span class="settings-row-hint">{t('settings.catalogHint', { count: CATALOG_TASK_COUNT })}</span></span>
      <Icon name="chevronRight" class="settings-row-chevron" />
    </button>
    <button type="button" class="settings-row" onclick={() => ui.go('profile')}>
      <span class="settings-row-icon"><Icon name="flame" /></span>
      <span class="settings-row-text"><span class="settings-row-title">{t('goal.title')}</span><span class="settings-row-hint">{t('settings.goalHint')}</span></span>
      <span class="settings-row-value">{habitual.profile.activeDailyXPGoal} XP</span>
    </button>
    <div class="settings-row">
      <span class="settings-row-icon"><Icon name="moon" /></span>
      <span class="settings-row-text">
        <span class="settings-row-title" id="dayEndsLabel">{t('settings.dayEnds')}</span>
        <span class="settings-row-hint" id="dayEndsHint">{t('settings.dayEndsHint')}</span>
      </span>
      <Select id="dayEndsAt" labelledby="dayEndsLabel" describedby="dayEndsHint" class="settings-select" value={settings.dayEndsAt} options={DAY_ENDS} onchange={(v) => void habitual.updateSettings({ dayEndsAt: v })} />
    </div>
    <Switch label={t('settings.mediumBoss')} hint={t('settings.mediumBossHint')} checked={settings.bossMediumFallback} onchange={(v) => void habitual.updateSettings({ bossMediumFallback: v })} />
  </div>

  <h2 class="t-section-label">{t('settings.notifications')}</h2>
  <div class="panel settings-group" id="notificationSettings">
    {#if access === 'unavailable'}
      <p class="settings-row-hint notify-note">{t('notify.webOnly')}</p>
    {:else if access !== 'granted'}
      <button type="button" class="notice" id="allowNotifications" onclick={allow}>
        <Icon name="clock" />
        <span class="notice-text">
          <span class="notice-title">{t('notify.offTitle')}</span>
          <span class="notice-detail">{access === 'denied' ? t('notify.denied') : t('notify.offDetail')}</span>
        </span>
        <Icon name="chevronRight" class="notice-chevron" />
      </button>
    {/if}
    <Switch label={t('notify.morning')} hint={t('notify.morningHint')} checked={toggles.morningPlan} onchange={(v) => toggle('morningPlan', v)} />
    {#if toggles.morningPlan}
      <div class="settings-time">
        <TimeField id="morningTime" value={settings.morningPlanTime} label={t('notify.morningTime')} onchange={(v) => void habitual.updateSettings({ morningPlanTime: v || settings.morningPlanTime })} />
      </div>
    {/if}
    <Switch label={t('notify.dailyNudge')} hint={t('notify.dailyNudgeHint')} checked={toggles.dailyNudge} onchange={(v) => toggle('dailyNudge', v)} />
    {#if toggles.dailyNudge}
      <div class="settings-time">
        <TimeField id="nudgeTime" value={settings.dailyNudgeTime} label={t('notify.nudgeTime')} onchange={(v) => void habitual.updateSettings({ dailyNudgeTime: v || settings.dailyNudgeTime })} />
      </div>
    {/if}
    <Switch label={t('notify.lastCall')} hint={t('notify.lastCallHint')} checked={toggles.lastCall} onchange={(v) => toggle('lastCall', v)} />
    <Switch label={t('notify.rust')} hint={t('notify.rustHint')} checked={toggles.rustWarnings} onchange={(v) => toggle('rustWarnings', v)} />
    <Switch label={t('notify.tasks')} hint={t('notify.tasksHint')} checked={toggles.taskReminders} onchange={(v) => toggle('taskReminders', v)} />
    <Switch label={t('notify.boss')} hint={t('notify.bossHint')} checked={toggles.bossAlerts} onchange={(v) => toggle('bossAlerts', v)} />
    <Switch label={t('notify.quiet')} hint={t('notify.quietHint')} checked={toggles.quietHours} onchange={(v) => toggle('quietHours', v)} />
    {#if toggles.quietHours}
      <div class="settings-time">
        <TimeField id="quietStart" value={settings.quietHoursStart} label={t('notify.quietFrom')} onchange={(v) => void habitual.updateSettings({ quietHoursStart: v || settings.quietHoursStart })} />
      </div>
      <div class="settings-time">
        <TimeField id="quietEnd" value={settings.quietHoursEnd} label={t('notify.quietTo')} onchange={(v) => void habitual.updateSettings({ quietHoursEnd: v || settings.quietHoursEnd })} />
      </div>
    {/if}
  </div>

  <BackupSection />

  <h2 class="t-section-label">{t('settings.about')}</h2>
  <div class="panel settings-group">
    <div class="settings-row">
      <span class="settings-row-text"><span class="settings-row-title">{t('settings.version')}</span></span>
      <span class="settings-row-value">{__APP_VERSION__}</span>
    </div>
    <div class="settings-row">
      <span class="settings-row-text"><span class="settings-row-title">{t('settings.eggs')}</span></span>
      <span class="settings-row-value" id="eggCount">{t('settings.eggsFound', { found: eggsFound(), total: EGGS.length })}</span>
    </div>
    <div class="settings-row">
      <span class="settings-row-text">
        <span class="settings-row-title">{t('settings.credits')}</span>
        <span class="settings-row-hint">{t('settings.creditsHint')}</span>
      </span>
    </div>
  </div>
  <p class="t-hint"><em>{t('about.privateTerm')}</em> {t('about.private')}</p>
</section>
