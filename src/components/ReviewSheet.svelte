<script lang="ts">
  // The week in review (not in the guide): offered once as a new week
  // begins, and any time from Insights. What last week came to, day by
  // day, and what this week asks for: skills going rusty, boosts to spend.
  import { countUp } from 'dusk-dawn';
  import { weekday, type IsoWeek } from '../domain/dates';
  import { weekReview } from '../domain/review';
  import { dayDate, n, shortDate, t, weekdayShort, type MessageKey } from '../i18n';
  import { habitual } from '../state/habitual.svelte';
  import { ui } from '../state/ui.svelte';
  import Icon from './ui/Icon.svelte';
  import Sheet from './ui/Sheet.svelte';

  let { week }: { week: IsoWeek } = $props();
  const r = $derived(weekReview(habitual.doc, week));

  const change = $derived.by((): { key: MessageKey; pct: number } | null => {
    if (r.previousXP === null) return null;
    if (r.previousXP === 0) return r.xp > 0 ? { key: 'review.upFromNothing', pct: 0 } : null;
    const pct = Math.round(((r.xp - r.previousXP) / r.previousXP) * 100);
    return { key: pct > 0 ? 'review.up' : pct < 0 ? 'review.down' : 'review.same', pct: Math.abs(pct) };
  });

  const DAY_STATE = { GOAL_MET: 'met_3', STREAK_FROZEN: 'frozen', VACATION: 'vacation', MISSED: 'none' } as const;
  const dayState = (d: (typeof r.days)[number]) => (d.outcome ? DAY_STATE[d.outcome] : 'none') + (d.outcome === 'MISSED' && d.xp > 0 ? ' heat-partial' : '');
  const dayWords = (d: (typeof r.days)[number]): string =>
    `${dayDate(d.date)}: ${d.outcome === null ? t('review.dayBefore') : t(`review.day.${d.outcome}` as MessageKey, { xp: n(d.xp) })}`;

  function close() {
    if ((habitual.settings.lastReviewedWeek ?? '') < week) void habitual.updateSettings({ lastReviewedWeek: week });
    ui.review = null;
  }
  function openSkill(id: string) {
    close();
    ui.skillId = id;
  }
  function spendBoosts() {
    close();
    ui.go('tasks');
  }
</script>

<Sheet title={t('review.title')} onclose={close}>
  {#snippet footer()}
    <button type="button" class="btn btn-primary" id="reviewDone" onclick={close}><Icon name="sunrise" />{t('review.start')}</button>
  {/snippet}
  <div class="review">
    <p class="t-field-label">{shortDate(r.from)} – {shortDate(r.to)}</p>
    <p class="review-xp"><span class="t-stat tabular" id="reviewXP" use:countUp={{ value: r.xp, format: n }}>{n(r.xp)}</span> <span class="t-data-small">XP</span></p>
    {#if change}<p class="t-body-small" id="reviewChange">{t(change.key, { pct: change.pct })}</p>{/if}

    <ol class="review-days" aria-label={t('review.days')}>
      {#each r.days as d (d.date)}
        <li title={dayWords(d)}>
          <span class="heat-cell heat-{dayState(d)}" aria-hidden="true"></span>
          <span class="t-data-small" aria-hidden="true">{weekdayShort(weekday(d.date)).slice(0, 1)}</span>
          <span class="visually-hidden">{dayWords(d)}</span>
        </li>
      {/each}
    </ol>

    <dl class="hairline-grid stat-grid is-compact">
      <div class="stat-tile"><dd class="tabular" id="reviewGoalDays">{r.goalDays} / {r.countedDays}</dd><dt class="t-field-label">{t('review.goalDays')}</dt></div>
      <div class="stat-tile"><dd class="tabular">{n(r.tasks)}</dd><dt class="t-field-label">{t('review.tasks')}</dt></div>
      {#if r.minutes > 0}<div class="stat-tile"><dd class="tabular">{n(r.minutes)}</dd><dt class="t-field-label">{t('review.minutes')}</dt></div>{/if}
      {#if r.bestDay}<div class="stat-tile"><dd class="tabular">{weekdayShort(weekday(r.bestDay.date))}</dd><dt class="t-field-label">{t('review.bestDay', { xp: n(r.bestDay.xp) })}</dt></div>{/if}
    </dl>

    {#if r.topSkills.length}
      <p class="t-field-label">{t('review.topSkills')}</p>
      <ul class="review-list">
        {#each r.topSkills as s (s.skillId)}<li><span>{s.name}</span><span class="tabular t-data-small">{n(s.xp)} XP</span></li>{/each}
      </ul>
    {/if}

    {#if r.boss}
      <p class="t-body-small review-boss"><Icon name="swords" size={16} />{t(r.boss.outcome === 'DEFEATED' ? 'review.bossWon' : 'review.bossLost', { title: r.boss.title })}</p>
    {/if}

    <p class="t-field-label review-ahead">{t('review.ahead')}</p>
    {#if r.needing.length}
      <p class="t-body-small">{t('review.needing')}</p>
      <div class="chip-row">
        {#each r.needing as s (s.skillId)}
          <button type="button" class="chip" onclick={() => openSkill(s.skillId)}><Icon name="rust" />{s.name}</button>
        {/each}
      </div>
    {/if}
    {#if r.boostsLeft > 0}
      <button type="button" class="settings-row review-boosts" id="reviewBoosts" onclick={spendBoosts}>
        <span class="settings-row-icon"><Icon name="zap" /></span>
        <span class="settings-row-text">
          <span class="settings-row-title">{t('review.boosts', { count: r.boostsLeft })}</span>
          <span class="settings-row-hint">{t('review.boostsHint')}</span>
        </span>
        <Icon name="chevronRight" class="settings-row-chevron" />
      </button>
    {:else if !r.needing.length}
      <p class="t-body-small">{t('review.clear')}</p>
    {/if}
  </div>
</Sheet>
