<script lang="ts">
  // The profile, for looking forward: the rank's emblem and the next to win,
  // the tokens as small chips that explain themselves, the badges won and
  // nearly won, the ranks in a strip, and the record (only what has begun).
  // The plan (goal, vacation, title) waits in its own sheet.
  import { staggerOnce } from '../lib/motion';
  import { countUp } from 'dusk-dawn';
  import { ERAS, nextRank, profileProgress, profileXPForLevel, rankForLevel, rankName, RANKS } from '../domain/progression';
  import { titleInfo } from '../domain/titles';
  import { ACHIEVEMENTS } from '../domain/achievements';
  import { TOKEN_CAPS } from '../domain/engine';
  import type { IconName } from '../domain/icons';
  import { longDate, n, t, type MessageKey } from '../i18n';
  import { habitual } from '../state/habitual.svelte';
  import { ui } from '../state/ui.svelte';
  import Icon from './ui/Icon.svelte';
  import Art from './ui/Art.svelte';
  import InfoSheet from './ui/InfoSheet.svelte';
  import PlanSheet from './PlanSheet.svelte';
  import { closest, latest } from '../lib/badges';
  import { boostAllowance } from '../domain/progression';
  import SectionHead from './ui/SectionHead.svelte';
  import Medal from './ui/Medal.svelte';

  const p = $derived(habitual.profile);
  const progress = $derived(profileProgress(p.totalProfileXP));
  const rank = $derived(rankForLevel(progress.level));
  const upcoming = $derived(nextRank(progress.level));
  const title = $derived(p.equippedTitleId ? titleInfo(p.equippedTitleId) : null);
  const bossesBeaten = $derived(habitual.doc.bossProjectHistory.filter((h) => h.outcome === 'DEFEATED' && !h.isUndone).length);
  const timerHours = $derived(
    Math.floor(habitual.doc.completions.filter((r) => !r.isUndone && r.timerUsed).reduce((sum, r) => sum + r.durationSecondsLogged, 0) / 3600),
  );

  // The record shows only what has begun: a wall of zeros says nothing.
  const record = $derived(
    (
      [
        [habitual.streak, 'profile.streak'],
        [p.longestStreak, 'profile.longest'],
        [p.totalGoalMetDays, 'profile.goalDays'],
        [p.currentZeroRustStreak, 'profile.zeroRust'],
        [bossesBeaten, 'profile.bosses'],
        [p.currentBossWinStreak, 'profile.bossStreak'],
        [p.longestBossWinStreak, 'profile.bossLongest'],
        [timerHours, 'profile.timerHours'],
      ] as [number, MessageKey][]
    ).filter(([value]) => value > 0),
  );

  type Token = { id: string; icon: IconName; name: MessageKey; hint: MessageKey; value: string; domId?: string };
  const tokens = $derived<Token[]>([
    { id: 'freeze', icon: 'snowflake', name: 'token.freezes', hint: 'token.freezesHint', value: `${p.tokens.streakFreezes} / ${TOKEN_CAPS.streakFreezes}`, domId: 'freezeCount' },
    { id: 'vacation', icon: 'umbrella', name: 'token.vacations', hint: 'token.vacationsHint', value: `${p.tokens.vacationDays} / ${TOKEN_CAPS.vacationDays}` },
    { id: 'reroll', icon: 'dice', name: 'token.rerolls', hint: 'token.rerollsHint', value: `${p.tokens.rerollTokens} / ${TOKEN_CAPS.rerollTokens}` },
    { id: 'boost', icon: 'zap', name: 'token.boosts', hint: 'token.boostsHint', value: `${p.weeklyBoosts.remaining} / ${boostAllowance(progress.level)}`, domId: 'boostCount' },
  ]);
  let tokenOpen = $state<string | null>(null);
  const openToken = $derived(tokens.find((x) => x.id === tokenOpen));
  let planOpen = $state(false);
  const planLine = $derived(
    [
      t('plan.goal', { goal: n(p.pendingDailyXPGoal ?? p.activeDailyXPGoal) }),
      p.vacation.isActive && p.vacation.endDate ? t('plan.vacation', { date: longDate(p.vacation.endDate) }) : null,
      title ? t('plan.titled', { title: title.name }) : null,
    ]
      .filter(Boolean)
      .join(' · '),
  );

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

  <ul class="token-row" aria-label={t('profile.tokens')} use:staggerOnce={'profile-tokens'}>
    {#each tokens as tk (tk.id)}
      <li>
        <button type="button" class="chip tool-chip" title={t(tk.name)} aria-label={t('token.open', { name: t(tk.name), value: tk.value })} onclick={() => (tokenOpen = tk.id)}>
          <Icon name={tk.icon} /><span class="tabular" id={tk.domId}>{tk.value}</span>
        </button>
      </li>
    {/each}
  </ul>

  <button type="button" class="panel plan-row dd-pressable" id="openPlan" onclick={() => (planOpen = true)}>
    <span class="settings-row-icon"><Icon name="calendar" /></span>
    <span class="settings-row-text"><span class="settings-row-title">{t('plan.title')}</span><span class="settings-row-hint">{planLine}</span></span>
    <Icon name="chevronRight" class="settings-row-chevron" />
  </button>
  <button type="button" class="panel plan-row dd-pressable" id="openGuide" onclick={() => (ui.guide = 'xp')}>
    <span class="settings-row-icon"><Icon name="lightbulb" /></span>
    <span class="settings-row-text"><span class="settings-row-title">{t('guide.open')}</span><span class="settings-row-hint">{t('guide.openHint')}</span></span>
    <Icon name="chevronRight" class="settings-row-chevron" />
  </button>

  <SectionHead title={t('badges.title')} count="{won} / {ACHIEVEMENTS.length}" />
  <div class="panel badge-panel">
    {#if recent.length}
      <p class="t-field-label">{t('badges.recent')}</p>
      <ul class="medal-grid is-shelf" use:staggerOnce={'profile-recent'}>
        {#each recent as badge (badge.id)}
          <li><Medal {badge} size={64} onclick={() => (ui.detail = { kind: 'badge', id: badge.id })} /></li>
        {/each}
      </ul>
    {:else}
      <p class="t-hint">{t('badges.none')}</p>
    {/if}
    {#if near.length}
      <p class="t-field-label">{t('badges.closest')}</p>
      <ul class="medal-grid is-shelf" use:staggerOnce={'profile-near'}>
        {#each near as { badge, count, fraction } (badge.id)}
          <li>
            <Medal {badge} locked progress={fraction} size={64} state="{n(count)} / {n(badge.target)}" onclick={() => (ui.detail = { kind: 'badge', id: badge.id })} />
          </li>
        {/each}
      </ul>
    {/if}
    <button type="button" class="btn btn-secondary badge-open" id="openBadges" onclick={() => (ui.badgesOpen = true)}>{t('badges.open')}</button>
  </div>

  <SectionHead title={t('ranks.title')} count="{p.highestRankReached} / {RANKS.length}" />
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

  <SectionHead title={t('profile.record')} />
  {#if record.length}
    <dl class="hairline-grid stat-grid is-compact">
      {#each record as [value, key] (key)}
        <div class="stat-tile"><dd class="tabular" use:countUp={{ value, format: n }}>{n(value)}</dd><dt class="t-field-label">{t(key)}</dt></div>
      {/each}
    </dl>
  {:else}
    <p class="t-hint">{t('profile.recordEmpty')}</p>
  {/if}
</section>

{#if openToken}
  <InfoSheet title={t(openToken.name)} icon={openToken.icon} value={openToken.value} text={t(openToken.hint)} onclose={() => (tokenOpen = null)} />
{/if}
{#if planOpen}<PlanSheet onclose={() => (planOpen = false)} />{/if}
