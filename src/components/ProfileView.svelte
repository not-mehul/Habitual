<script lang="ts">
  // The profile: the rank's emblem and the next to win, the badges won and
  // nearly won, the ranks in a strip, the record, tokens, the Daily XP
  // Goal, Vacation Mode and titles.
  import { ERAS, nextRank, profileProgress, profileXPForLevel, rankForLevel, rankName, RANKS } from '../domain/progression';
  import { titleInfo } from '../domain/titles';
  import { ACHIEVEMENTS } from '../domain/achievements';
  import { TOKEN_CAPS } from '../domain/engine';
  import { MAX_DAILY_GOAL, MIN_DAILY_GOAL } from '../domain/doc';
  import { longDate, n, t } from '../i18n';
  import { fail } from '../lib/actions';
  import { habitual } from '../state/habitual.svelte';
  import { ui } from '../state/ui.svelte';
  import DateField from './ui/DateField.svelte';
  import Icon from './ui/Icon.svelte';
  import Stepper from './ui/Stepper.svelte';
  import Art from './ui/Art.svelte';
  import { closest, latest } from '../lib/badges';
  import { boostAllowance } from '../domain/progression';

  const p = $derived(habitual.profile);
  const progress = $derived(profileProgress(p.totalProfileXP));
  const rank = $derived(rankForLevel(progress.level));
  const upcoming = $derived(nextRank(progress.level));
  const title = $derived(p.equippedTitleId ? titleInfo(p.equippedTitleId) : null);
  const bossesBeaten = $derived(habitual.doc.bossProjectHistory.filter((h) => h.outcome === 'DEFEATED' && !h.isUndone).length);
  const timerHours = $derived(
    Math.floor(habitual.doc.completions.filter((r) => !r.isUndone && r.timerUsed).reduce((sum, r) => sum + r.durationSecondsLogged, 0) / 3600),
  );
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

  const won = $derived(Object.keys(habitual.doc.achievements).length);
  const recent = $derived(latest(habitual.doc, 3));
  const near = $derived(closest(habitual.doc, habitual.now, 3));

  // The rank strip opens on the current rank, without moving the page.
  let strip = $state<HTMLOListElement>();
  $effect(() => {
    const current = strip?.querySelector<HTMLElement>('.is-current');
    if (strip && current) strip.scrollLeft = current.offsetLeft - (strip.clientWidth - current.clientWidth) / 2;
  });
</script>

<section id="view-profile" aria-labelledby="tab-profile">
  <div class="panel profile-hero">
    <button type="button" class="profile-emblem dd-pressable" aria-label={t('ranks.open', { title: rank.title })} onclick={() => (ui.detail = { kind: 'rank', index: rank.index })}>
      <Art {rank} size={128} />
    </button>
    <div class="profile-hero-text">
      <p class="eyebrow">{t('profile.rankEra', { numeral: rank.numeral, era: ERAS[rank.era - 1] ?? '' })}</p>
      <h2 class="t-section-heading">{rankName(progress.level)}</h2>
      {#if title && title.name !== rank.title}<p class="t-tagline">{title.name}</p>{/if}
      <p class="t-data-small">
        {t('profile.level', { level: progress.level })} · {t('profile.totalXP', { xp: n(p.totalProfileXP) })}
      </p>
    </div>
  </div>
  <div class="profile-next">
    <div class="meter" role="progressbar" aria-label={t('profile.toNext', { xp: n(progress.toNext), level: progress.level + 1 })} aria-valuemin={0} aria-valuemax={progress.span} aria-valuenow={progress.into}>
      <div class="meter-fill" style:width="{progress.fraction * 100}%"></div>
    </div>
    <p class="t-hint">{t('profile.toNext', { xp: n(progress.toNext), level: progress.level + 1 })}</p>
  </div>
  {#if upcoming}
    <button type="button" class="panel next-rank dd-pressable" id="nextRank" onclick={() => (ui.detail = { kind: 'rank', index: upcoming.index })}>
      <Art rank={upcoming} locked size={56} />
      <span class="next-rank-text">
        <span class="t-field-label">{t('ranks.next')}</span>
        <span class="next-rank-title">{upcoming.numeral} · {upcoming.title}</span>
        <span class="t-data-small">{t('profile.level', { level: upcoming.level })} · {t('ranks.toGo', { xp: n(Math.max(0, profileXPForLevel(upcoming.level) - p.totalProfileXP)) })}</span>
      </span>
      <Icon name="chevronRight" class="settings-row-chevron" />
    </button>
  {/if}

  <h3 class="list-head">{t('badges.title')} <span class="badge">{won} / {ACHIEVEMENTS.length}</span></h3>
  <div class="panel badge-panel">
    {#if recent.length}
      <p class="t-field-label">{t('badges.recent')}</p>
      <ul class="medal-grid is-shelf">
        {#each recent as badge (badge.id)}
          <li><button type="button" class="medal dd-pressable" onclick={() => (ui.detail = { kind: 'badge', id: badge.id })}><Art {badge} size={64} /><span class="medal-title">{badge.title}</span></button></li>
        {/each}
      </ul>
    {:else}
      <p class="t-hint">{t('badges.none')}</p>
    {/if}
    {#if near.length}
      <p class="t-field-label">{t('badges.closest')}</p>
      <ul class="medal-grid is-shelf">
        {#each near as { badge, count, fraction } (badge.id)}
          <li>
            <button type="button" class="medal dd-pressable" onclick={() => (ui.detail = { kind: 'badge', id: badge.id })}>
              <Art {badge} locked progress={fraction} size={64} />
              <span class="medal-title">{badge.title}</span>
              <span class="medal-state tabular">{n(count)} / {n(badge.target)}</span>
            </button>
          </li>
        {/each}
      </ul>
    {/if}
    <button type="button" class="btn btn-secondary badge-open" id="openBadges" onclick={() => (ui.badgesOpen = true)}>
      {t('badges.open')} · {t('badges.count', { unlocked: won, total: ACHIEVEMENTS.length })}
    </button>
  </div>

  <h3 class="list-head">{t('ranks.title')} <span class="badge">{p.highestRankReached} / {RANKS.length}</span></h3>
  <ol class="rank-strip" id="rankStrip" bind:this={strip} aria-label={t('ranks.title')}>
    {#each RANKS as r (r.index)}
      {@const reached = r.index <= p.highestRankReached}
      <li class:is-current={r.index === rank.index}>
        <button type="button" class="rank-cell dd-pressable" data-rank={r.index} onclick={() => (ui.detail = { kind: 'rank', index: r.index })}>
          <Art rank={r} locked={!reached} size={72} />
          <span class="medal-title">{r.title}</span>
          <span class="medal-state">{reached ? t('ranks.reached') : t('profile.level', { level: r.level })}</span>
        </button>
      </li>
    {/each}
  </ol>

  <h3 class="list-head">{t('profile.record')}</h3>
  <dl class="hairline-grid stat-grid">
    <div class="stat-tile"><dd class="t-stat tabular">{habitual.streak}</dd><dt class="t-field-label">{t('profile.streak')}</dt></div>
    <div class="stat-tile"><dd class="t-stat tabular">{p.longestStreak}</dd><dt class="t-field-label">{t('profile.longest')}</dt></div>
    <div class="stat-tile"><dd class="t-stat tabular">{p.totalGoalMetDays}</dd><dt class="t-field-label">{t('profile.goalDays')}</dt></div>
    <div class="stat-tile"><dd class="t-stat tabular">{p.currentZeroRustStreak}</dd><dt class="t-field-label">{t('profile.zeroRust')}</dt></div>
    <div class="stat-tile"><dd class="t-stat tabular">{bossesBeaten}</dd><dt class="t-field-label">{t('profile.bosses')}</dt></div>
    <div class="stat-tile"><dd class="t-stat tabular">{p.currentBossWinStreak}</dd><dt class="t-field-label">{t('profile.bossStreak')}</dt></div>
    <div class="stat-tile"><dd class="t-stat tabular">{p.longestBossWinStreak}</dd><dt class="t-field-label">{t('profile.bossLongest')}</dt></div>
    <div class="stat-tile"><dd class="t-stat tabular">{timerHours}</dd><dt class="t-field-label">{t('profile.timerHours')}</dt></div>
  </dl>

  <h3 class="list-head">{t('profile.tokens')}</h3>
  <div class="panel settings-group">
    <div class="settings-row">
      <span class="settings-row-icon"><Icon name="snowflake" /></span>
      <span class="settings-row-text"><span class="settings-row-title">{t('token.freezes')}</span><span class="settings-row-hint">{t('token.freezesHint')}</span></span>
      <span class="settings-row-value tabular" id="freezeCount">{p.tokens.streakFreezes} / {TOKEN_CAPS.streakFreezes}</span>
    </div>
    <div class="settings-row">
      <span class="settings-row-icon"><Icon name="umbrella" /></span>
      <span class="settings-row-text"><span class="settings-row-title">{t('token.vacations')}</span><span class="settings-row-hint">{t('token.vacationsHint')}</span></span>
      <span class="settings-row-value tabular">{p.tokens.vacationDays} / {TOKEN_CAPS.vacationDays}</span>
    </div>
    <div class="settings-row">
      <span class="settings-row-icon"><Icon name="dice" /></span>
      <span class="settings-row-text"><span class="settings-row-title">{t('token.rerolls')}</span><span class="settings-row-hint">{t('token.rerollsHint')}</span></span>
      <span class="settings-row-value tabular">{p.tokens.rerollTokens} / {TOKEN_CAPS.rerollTokens}</span>
    </div>
    <div class="settings-row">
      <span class="settings-row-icon"><Icon name="zap" /></span>
      <span class="settings-row-text"><span class="settings-row-title">{t('token.boosts')}</span><span class="settings-row-hint">{t('token.boostsHint')}</span></span>
      <span class="settings-row-value tabular" id="boostCount">{p.weeklyBoosts.remaining} / {boostAllowance(progress.level)}</span>
    </div>
  </div>

  <h3 class="list-head">{t('goal.title')}</h3>
  <div class="panel goal-panel">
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

  <h3 class="list-head">{t('vacation.title')}</h3>
  <div class="panel vacation-panel">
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

  <h3 class="list-head">{t('titles.title')}</h3>
  <div class="chip-row" role="radiogroup" aria-label={t('titles.title')}>
    <button type="button" class="chip" role="radio" aria-checked={p.equippedTitleId === null} onclick={() => void habitual.equipTitle(null)}>{t('titles.none')}</button>
    {#each titles as info (info.id)}
      <button type="button" class="chip" role="radio" aria-checked={p.equippedTitleId === info.id} title={info.source} onclick={() => void habitual.equipTitle(info.id)}>{info.name}</button>
    {/each}
  </div>
  <p class="field-hint">{t('titles.hintFeats')}</p>

</section>
