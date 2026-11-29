<script lang="ts">
  // Settings (style.md §8.17): appearance, your data, about.
  import type { ThemeSetting } from '../domain/types';
  import { CATALOG_TASK_COUNT } from '../domain/catalog';
  import { t, type MessageKey } from '../i18n';
  import { EGGS, eggsFound } from '../lib/delight';
  import { habitual } from '../state/habitual.svelte';
  import { ui } from '../state/ui.svelte';
  import Icon from './ui/Icon.svelte';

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
          <button type="button" role="radio" aria-checked={habitual.settings.theme === theme.id} onclick={() => void habitual.updateSettings({ theme: theme.id })}>{t(theme.key)}</button>
        {/each}
      </div>
    </div>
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
  </div>

  <h2 class="t-section-label">{t('settings.data')}</h2>
  <div class="panel settings-group">
    <div class="settings-row">
      <span class="settings-row-icon"><Icon name="folder" /></span>
      <span class="settings-row-text"><span class="settings-row-title">{t('settings.storage')}</span><span class="settings-row-hint">{t('settings.storageHint')}</span></span>
      <span class="settings-row-value">{t('settings.records', { count: habitual.doc.completions.filter((r) => !r.isUndone).length })}</span>
    </div>
  </div>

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
