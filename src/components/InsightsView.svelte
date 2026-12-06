<script lang="ts">
  // The analytics suite (build guide §11): the year as a heatmap, XP by
  // window, skill and effort, time and speed, rhythms, streaks and rust,
  // Boss Projects and badges, and the personal records. Charts follow the
  // dataviz rules: one amber ramp for magnitude (validated in both themes),
  // the series tokens for identity, text in text tokens, a readout on
  // hover or tap, and every figure also in words. A few numbers per section,
  // the rest in a line; a section with nothing yet to say is left out; and
  // until there is a week of history, only the year, XP and skills show.

  // Patterns need history: under a week of active days, say so plainly.
  const WEEK = 7;
  import { countUp } from 'dusk-dawn';
  import { analytics, heatMonths, type HeatCell, type HeatState } from '../domain/analytics';
  import { longDate, monthLong, n, shortDate, t, weekdayShort, type MessageKey } from '../i18n';
  import { tierLabel } from '../lib/labels';
  import { habitual } from '../state/habitual.svelte';
  import { ui } from '../state/ui.svelte';
  import EmptyState from './ui/EmptyState.svelte';
  import Icon from './ui/Icon.svelte';
  import BarList from './BarList.svelte';
  import type { ScheduleMode } from '../domain/types';
  import SectionHead from './ui/SectionHead.svelte';
  import { lastWeek } from '../domain/review';

  const MODE_KEY: Record<ScheduleMode, MessageKey> = { FIXED: 'mode.fixed', ROLLING: 'mode.rolling', REPEATABLE_ANYTIME: 'mode.anytime', ONE_OFF: 'mode.oneOff' };
  const a = $derived(analytics(habitual.doc, habitual.now, { tier: tierLabel, mode: (m) => t(MODE_KEY[m]) }));
  const pct = (x: number) => `${Math.round(x * 100)}%`;

  // The heatmap: 53 columns of weeks, Monday at the top.
  const months = $derived(heatMonths(a.heat));
  const STATE_KEY: Record<HeatState, MessageKey> = {
    MET_3: 'heat.met3',
    MET_2: 'heat.met2',
    MET_1: 'heat.met1',
    PARTIAL: 'heat.partial',
    FROZEN: 'heat.frozen',
    VACATION: 'heat.vacation',
    NONE: 'heat.none',
  };
  const LEGEND: HeatState[] = ['NONE', 'PARTIAL', 'MET_1', 'MET_2', 'MET_3', 'FROZEN', 'VACATION'];
  let pickedIndex = $state<number | null>(null);
  const picked = $derived(pickedIndex === null ? null : (a.heat[pickedIndex] ?? null));
  function pointAt(e: Event) {
    const i = Number((e.target as HTMLElement).dataset?.i);
    if (Number.isInteger(i) && !a.heat[i]?.future) pickedIndex = i;
  }
  // Columns are weeks, rows are weekdays: left and right move a week, up and down a day.
  function step(e: KeyboardEvent) {
    const by = ({ ArrowLeft: -7, ArrowRight: 7, ArrowUp: -1, ArrowDown: 1 } as Record<string, number>)[e.key];
    if (by === undefined) return;
    e.preventDefault();
    const last = a.heat.findLastIndex((c) => !c.future);
    const from = pickedIndex ?? last;
    pickedIndex = Math.min(last, Math.max(0, from + by));
  }
  const readout = (c: HeatCell) =>
    c.state === 'NONE' ? t('heat.readNone', { date: longDate(c.date) }) : t('heat.read', { date: longDate(c.date), xp: n(c.xp), goal: n(c.goal), state: t(STATE_KEY[c.state]) });
  const metDays = $derived(a.heat.filter((c) => c.state.startsWith('MET')).length);
  const peak = $derived(Math.max(1, ...a.weekdays.map((w) => w.xp)));
  const bossLine = $derived(
    [t('boss.line', { spawned: a.boss.spawned, streak: a.boss.streak, best: a.boss.longestStreak }), a.boss.avgHoursToDefeat !== null ? t('boss.avg', { hours: a.boss.avgHoursToDefeat }) : '']
      .filter(Boolean)
      .join(' '),
  );
  const DAYPARTS: MessageKey[] = ['part.morning', 'part.afternoon', 'part.evening', 'part.late'];
  const activeDays = $derived(new Set(habitual.doc.completions.filter((r) => !r.isUndone).map((r) => r.localDate)).size);
  const thin = $derived(activeDays < WEEK);
  const timed = $derived(a.time.timerHoursAll > 0 || a.speed.bonuses > 0 || a.time.perSkill.length > 0);
  const reviewWeek = $derived(lastWeek(habitual.doc, habitual.now));
  const hasRecords = $derived(Object.values(a.records).some(Boolean));
</script>

<section id="view-insights" aria-labelledby="tab-insights" class="insights">
  <div class="section-head">
    <h2>{t('insights.title')}</h2>
    <span class="t-data-small">{t('insights.since', { count: a.streaks.goalDays })}</span>
  </div>

  {#if habitual.doc.completions.every((r) => r.isUndone)}
    <EmptyState icon="chart" title={t('insights.emptyTitle')} text={t('insights.emptyText')} action={t('tabs.today')} onaction={() => ui.go('today')} />
  {:else}
    {#if thin}
      <div class="notice" role="status" id="insightsThin">
        <Icon name="calendar" />
        <span class="notice-text">
          <span class="notice-title">{t('insights.thinTitle')}</span>
          <span class="notice-detail">{t('insights.thinDetail', { count: activeDays, week: WEEK })}</span>
        </span>
      </div>
    {/if}

    {#if reviewWeek}
      <button type="button" class="panel plan-row dd-pressable" id="openReview" onclick={() => (ui.review = reviewWeek)}>
        <span class="settings-row-icon"><Icon name="calendar" /></span>
        <span class="settings-row-text"><span class="settings-row-title">{t('review.open')}</span><span class="settings-row-hint">{t('review.openHint')}</span></span>
        <Icon name="chevronRight" class="settings-row-chevron" />
      </button>
    {/if}

    <!-- The year at a glance -->
    <SectionHead title={t('insights.year')} />
    <div class="panel heat-panel">
      <div class="heat-scroll">
        <div class="heat-months" aria-hidden="true">
          {#each months as m (m.column)}<span style:grid-column="{m.column + 1}">{monthLong(m.month).slice(0, 3)}</span>{/each}
        </div>
        <!-- One control for the whole map: point or tap a day, or move with the arrow keys. -->
        <div
          class="heatmap"
          role="slider"
          tabindex="0"
          aria-label={t('heat.summary', { met: metDays })}
          aria-valuemin={0}
          aria-valuemax={a.heat.length - 1}
          aria-valuenow={pickedIndex ?? a.heat.findLastIndex((c) => !c.future)}
          aria-valuetext={picked ? readout(picked) : t('heat.hint')}
          onpointermove={pointAt}
          onclick={pointAt}
          onpointerleave={() => (pickedIndex = null)}
          onkeydown={step}
        >
          {#each a.heat as cell, i (cell.date)}
            <span class="heat-cell heat-{cell.state.toLowerCase()}" class:is-future={cell.future} class:is-picked={pickedIndex === i} data-i={i}></span>
          {/each}
        </div>
      </div>
      <p class="heat-readout t-data-small" id="heatReadout" aria-live="polite">{picked ? readout(picked) : t('heat.hint')}</p>
      <ul class="heat-legend">
        {#each LEGEND as s (s)}<li><span class="heat-cell heat-{s.toLowerCase()}" aria-hidden="true"></span>{t(STATE_KEY[s])}</li>{/each}
      </ul>
    </div>

    <!-- XP -->
    <SectionHead title={t('insights.xp')} />
    <dl class="hairline-grid stat-grid is-compact">
      <div class="stat-tile"><dd class="tabular" use:countUp={{ value: a.xp.week, format: n }}>{n(a.xp.week)}</dd><dt class="t-field-label">{t('xp.week')}</dt></div>
      <div class="stat-tile"><dd class="tabular" use:countUp={{ value: a.xp.thisMonth, format: n }}>{n(a.xp.thisMonth)}</dd><dt class="t-field-label">{t('xp.thisMonth')}</dt></div>
      <div class="stat-tile"><dd class="tabular" use:countUp={{ value: a.xp.all, format: n }}>{n(a.xp.all)}</dd><dt class="t-field-label">{t('xp.all')}</dt></div>
    </dl>
    {#if !thin}<p class="t-hint">{t('xp.averages', { d7: n(a.averages.d7), d30: n(a.averages.d30), d90: n(a.averages.d90) })}</p>{/if}

    <SectionHead title={t('insights.skills')} />
    <div class="panel">
      <BarList
        label={t('insights.skills')}
        rows={a.skills.map((s) => ({ label: s.label, detail: `${t('profile.level', { level: s.level })} · ${s.tier}${s.stars ? ` · ${t('skill.stars', { count: s.stars })}` : ''}`, value: s.xp, text: `${n(s.xp)} XP · ${pct(s.share)}` }))}
      />
    </div>

    {#if !thin}
    <SectionHead title={t('insights.effort')} />
    <div class="panel insight-pair">
      <BarList label={t('task.effort')} rows={a.tiers.map((s) => ({ label: s.label, value: s.xp, text: `${t('insights.done', { count: s.count })} · ${pct(s.share)}` }))} />
      <BarList label={t('task.schedule')} rows={a.modes.map((s) => ({ label: s.label, value: s.xp, text: `${t('insights.done', { count: s.count })} · ${pct(s.share)}` }))} />
    </div>

    <!-- Time, speed and rhythm -->
    {#if timed}
      <SectionHead title={t('insights.time')} />
      <dl class="hairline-grid stat-grid is-compact">
        <div class="stat-tile"><dd class="tabular" use:countUp={{ value: a.time.timerHoursAll, decimals: Number.isInteger(a.time.timerHoursAll) ? 0 : 1 }}>{a.time.timerHoursAll}</dd><dt class="t-field-label">{t('time.hoursAll')}</dt></div>
        <div class="stat-tile"><dd class="tabular" use:countUp={{ value: a.speed.bonuses }}>{a.speed.bonuses}</dd><dt class="t-field-label">{t('speed.bonuses')}</dt></div>
      </dl>
      <p class="t-hint">
        {t('speed.line', { xp: n(a.speed.bonusXP), hours: a.speed.savedHours, pct: pct(a.speed.avgSavedPct) })}
        {t('time.perTier', { easy: a.time.perTier[0]!.value, medium: a.time.perTier[1]!.value, hard: a.time.perTier[2]!.value })}
      </p>
      {#if a.time.perSkill.length}
        <div class="panel"><BarList label={t('time.perSkill')} rows={a.time.perSkill.map((s) => ({ label: s.label, value: s.value, text: t('time.hours', { count: s.value }) }))} /></div>
      {/if}
    {/if}

    <SectionHead title={t('insights.week')} />
    <div class="panel">
      <div class="weekday-chart" role="img" aria-label={a.weekdays.map((w) => `${weekdayShort(w.label)} ${w.xp} XP`).join(', ')}>
        {#each a.weekdays as w (w.label)}
          <div class="weekday-col" title={t('week.read', { day: weekdayShort(w.label), xp: w.xp, count: w.completions })}>
            <span class="weekday-value tabular">{w.xp}</span>
            <span class="weekday-bar" style:height="{(w.xp / peak) * 100}%"></span>
            <span class="weekday-label">{weekdayShort(w.label)}</span>
          </div>
        {/each}
      </div>
      <p class="field-hint">{t('week.hint')}</p>
      <BarList label={t('insights.dayparts')} rows={a.dayparts.map((v, i) => ({ label: t(DAYPARTS[i]!), value: v, text: t('insights.done', { count: v }) }))} />
    </div>

    {#if a.topTasks.length}
      <SectionHead title={t('insights.top')} />
      <div class="panel insight-pair">
        <BarList label={t('insights.top')} rows={a.topTasks.map((x) => ({ label: x.label, value: x.value, text: `${x.value}×` }))} />
        {#if a.topBoosted.length}<BarList label={t('insights.topBoosted')} rows={a.topBoosted.map((x) => ({ label: x.label, value: x.value, text: `${x.value}×` }))} />{/if}
      </div>
    {/if}

    <!-- Streaks, rust, economy -->
    <SectionHead title={t('insights.streaks')} />
    <dl class="hairline-grid stat-grid is-compact">
      <div class="stat-tile"><dd class="tabular" use:countUp={{ value: a.streaks.current }}>{a.streaks.current}</dd><dt class="t-field-label">{t('profile.streak')}</dt></div>
      <div class="stat-tile"><dd class="tabular" use:countUp={{ value: a.streaks.longest }}>{a.streaks.longest}</dd><dt class="t-field-label">{t('profile.longest')}</dt></div>
      <div class="stat-tile"><dd class="tabular">{pct(a.streaks.hitRateAll)}</dd><dt class="t-field-label">{t('streaks.hitRate')}</dt></div>
    </dl>
    <p class="t-hint">{t('streaks.line', { d30: pct(a.streaks.hitRate30), d90: pct(a.streaks.hitRate90), days: a.streaks.goalDays })}</p>
    <div class="panel settings-group">
      <div class="settings-row"><span class="settings-row-icon"><Icon name="snowflake" /></span><span class="settings-row-text"><span class="settings-row-title">{t('token.freezes')}</span></span><span class="settings-row-value">{t('economy.earnedUsed', { a: a.economy.freezesEarned, b: a.economy.freezesUsed })}</span></div>
      <div class="settings-row"><span class="settings-row-icon"><Icon name="umbrella" /></span><span class="settings-row-text"><span class="settings-row-title">{t('token.vacations')}</span></span><span class="settings-row-value">{t('economy.earnedTaken', { a: a.economy.vacationEarned, b: a.economy.vacationTaken })}</span></div>
      <div class="settings-row"><span class="settings-row-icon"><Icon name="dice" /></span><span class="settings-row-text"><span class="settings-row-title">{t('token.rerolls')}</span></span><span class="settings-row-value">{t('economy.earnedUsed', { a: a.economy.rerollsEarned, b: a.economy.rerollsSpent })}</span></div>
      <div class="settings-row"><span class="settings-row-icon"><Icon name="sparkles" /></span><span class="settings-row-text"><span class="settings-row-title">{t('economy.overflow')}</span></span><span class="settings-row-value">{n(a.economy.overflowXP)} XP</span></div>
      <div class="settings-row"><span class="settings-row-icon"><Icon name="rust" /></span><span class="settings-row-text"><span class="settings-row-title">{t('rust.title')}</span><span class="settings-row-hint">{t('rust.line', { now: a.rust.rustyNow, rec: a.rust.recoveries })}</span></span><span class="settings-row-value">{t('rust.zero', { now: a.rust.zeroRustNow, best: a.rust.zeroRustLongest })}</span></div>
    </div>

    <!-- Boss Projects and badges -->
    {#if a.boss.spawned}
      <SectionHead title={t('insights.boss')} />
      <dl class="hairline-grid stat-grid is-compact">
        <div class="stat-tile"><dd class="tabular" use:countUp={{ value: a.boss.defeated }}>{a.boss.defeated}</dd><dt class="t-field-label">{t('boss.defeated')}</dt></div>
        <div class="stat-tile"><dd class="tabular" use:countUp={{ value: a.boss.expired }}>{a.boss.expired}</dd><dt class="t-field-label">{t('boss.expired')}</dt></div>
        <div class="stat-tile"><dd class="tabular" use:countUp={{ value: a.boss.bonusXP, format: n }}>{n(a.boss.bonusXP)}</dd><dt class="t-field-label">{t('boss.bonusXP')}</dt></div>
      </dl>
      <p class="t-hint">{bossLine} {t('boss.winLine', { pct: pct(a.boss.winRate) })}</p>
    {/if}

    <SectionHead title={t('insights.badges')} />
    <div class="panel">
      <BarList label={t('insights.badges')} max={1} rows={a.badges.perTier.map((x) => ({ label: t(`rarity.${x.tier.toLowerCase()}` as MessageKey), value: x.total ? x.unlocked / x.total : 0, text: `${x.unlocked} / ${x.total}` }))} />
      <p class="field-hint">{t('badges.line', { unlocked: a.badges.unlocked, total: a.badges.total, hidden: a.badges.hiddenFound, hiddenTotal: a.badges.hiddenTotal })}</p>
      <button type="button" class="btn btn-secondary badge-open" onclick={() => (ui.badgesOpen = true)}>{t('badges.open')}</button>
    </div>

    <!-- Personal records -->
    {#if hasRecords}
    <SectionHead title={t('insights.records')} />
    <div class="panel settings-group records">
      {#if a.records.bestDay}<div class="settings-row"><span class="settings-row-text"><span class="settings-row-title">{t('pr.bestDay')}</span><span class="settings-row-hint">{shortDate(a.records.bestDay.when)}</span></span><span class="settings-row-value">{n(a.records.bestDay.value)} XP</span></div>{/if}
      {#if a.records.bestWeek}<div class="settings-row"><span class="settings-row-text"><span class="settings-row-title">{t('pr.bestWeek')}</span><span class="settings-row-hint">{a.records.bestWeek.when}</span></span><span class="settings-row-value">{n(a.records.bestWeek.value)} XP</span></div>{/if}
      {#if a.records.mostTasks}<div class="settings-row"><span class="settings-row-text"><span class="settings-row-title">{t('pr.mostTasks')}</span><span class="settings-row-hint">{shortDate(a.records.mostTasks.when)}</span></span><span class="settings-row-value">{a.records.mostTasks.value}</span></div>{/if}
      {#if a.records.mostSkills}<div class="settings-row"><span class="settings-row-text"><span class="settings-row-title">{t('pr.mostSkills')}</span><span class="settings-row-hint">{shortDate(a.records.mostSkills.when)}</span></span><span class="settings-row-value">{a.records.mostSkills.value}</span></div>{/if}
      {#if a.records.longestSession}<div class="settings-row"><span class="settings-row-text"><span class="settings-row-title">{t('pr.session')}</span><span class="settings-row-hint">{a.records.longestSession.task} · {shortDate(a.records.longestSession.when)}</span></span><span class="settings-row-value">{a.records.longestSession.value} min</span></div>{/if}
      {#if a.records.bestSpeedBonus}<div class="settings-row"><span class="settings-row-text"><span class="settings-row-title">{t('pr.speed')}</span><span class="settings-row-hint">{a.records.bestSpeedBonus.task} · {shortDate(a.records.bestSpeedBonus.when)}</span></span><span class="settings-row-value">+{a.records.bestSpeedBonus.value} XP</span></div>{/if}
      {#if a.records.bestUnderPar}<div class="settings-row"><span class="settings-row-text"><span class="settings-row-title">{t('pr.underPar')}</span><span class="settings-row-hint">{a.records.bestUnderPar.task} · {shortDate(a.records.bestUnderPar.when)}</span></span><span class="settings-row-value">{a.records.bestUnderPar.value}%</span></div>{/if}
      {#if a.records.fastestBossHours}<div class="settings-row"><span class="settings-row-text"><span class="settings-row-title">{t('pr.boss')}</span></span><span class="settings-row-value">{t('time.hours', { count: a.records.fastestBossHours.value })}</span></div>{/if}
    </div>
    {/if}
    {/if}
  {/if}
</section>
