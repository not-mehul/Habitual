<script lang="ts">
  // One medal or rank emblem, large, with what it takes and what it gives.
  // As a reveal, it is the moment a badge or a rank is won: the piece is
  // struck in front of you, and the next one waits behind it.
  import { ACHIEVEMENTS, CATEGORIES, progressOf } from '../domain/achievements';
  import { facts } from '../domain/facts';
  import { ERAS, profileXPForLevel, RANKS } from '../domain/progression';
  import { n, shortDate, t, type MessageKey } from '../i18n';
  import { habitual } from '../state/habitual.svelte';
  import type { ArtRef } from '../state/ui.svelte';
  import Art from './ui/Art.svelte';
  import Modal from './ui/Modal.svelte';

  interface Props {
    item: ArtRef;
    /** Shown as a new unlock, with how many more wait after it. */
    reveal?: { more: number };
    onclose: () => void;
  }

  let { item, reveal, onclose }: Props = $props();

  const badge = $derived(item.kind === 'badge' ? ACHIEVEMENTS.find((a) => a.id === item.id) : undefined);
  const rank = $derived(item.kind === 'rank' ? RANKS[item.index - 1] : undefined);
  const won = $derived(badge ? habitual.doc.achievements[badge.id] : undefined);
  const reached = $derived(!!rank && habitual.profile.highestRankReached >= rank.index);
  const locked = $derived(reveal ? false : badge ? !won : !reached);
  const masked = $derived(!!badge?.isHidden && locked);
  const count = $derived(badge && !won ? progressOf(badge, facts(habitual.doc, habitual.now)) : 0);
  const xpToGo = $derived(rank && !reached ? Math.max(0, profileXPForLevel(rank.level) - habitual.profile.totalProfileXP) : 0);

  const title = $derived(masked ? t('badges.hiddenTitle') : (badge?.title ?? rank?.title ?? ''));
  const eyebrow = $derived(
    reveal
      ? t(badge ? 'reveal.badge' : 'reveal.rank')
      : badge
        ? `${t(`rarity.${badge.tier.toLowerCase()}` as MessageKey)} · ${CATEGORIES.find((c) => c.key === badge.category)?.name ?? ''}`
        : t('profile.rankEra', { numeral: rank?.numeral ?? '', era: ERAS[(rank?.era ?? 1) - 1] ?? '' }),
  );
</script>

<Modal {title} {eyebrow} closeLabel={t('action.close')} {onclose}>
  <div class="art-card" class:is-reveal={!!reveal} data-art-card={badge?.id ?? `rank-${rank?.index}`}>
    <div class="art-card-stage">
      {#if badge}
        <Art badge={badge} {locked} size={176} progress={badge.target > 1 ? count / badge.target : undefined} />
      {:else if rank}
        <Art {rank} {locked} size={176} />
      {/if}
    </div>

    {#if badge}
      <p class="t-body-small art-card-text">{masked ? t('badges.hiddenHint') : badge.description}</p>
      {#if won}
        <p class="t-data-small">{t('badges.unlocked', { date: shortDate(won.unlockedAt.slice(0, 10)) })}</p>
      {:else if !masked && badge.target > 1}
        <div class="meter" role="progressbar" aria-label={badge.title} aria-valuemin={0} aria-valuemax={badge.target} aria-valuenow={count}>
          <div class="meter-fill" style:width="{(count / badge.target) * 100}%"></div>
        </div>
        <p class="t-data-small tabular">{t('badges.toGo', { count: n(count), target: n(badge.target), left: n(badge.target - count) })}</p>
      {/if}
      {#if !masked && (badge.rewardTitle || badge.rewardReroll)}
        <ul class="art-card-rewards">
          {#if badge.rewardTitle}<li>{t('badges.titleReward', { title: badge.rewardTitle })}</li>{/if}
          {#if badge.rewardReroll}<li>{t('ranks.reroll')}</li>{/if}
        </ul>
      {/if}
    {:else if rank}
      <p class="t-body-small art-card-text">{t('profile.level', { level: rank.level })}</p>
      {#if !reached}<p class="t-data-small tabular">{t('ranks.toGo', { xp: n(xpToGo) })}</p>{/if}
      <ul class="art-card-rewards">
        <li>{t('ranks.titleReward', { title: rank.title })}</li>
        <li>{t('ranks.boosts', { count: rank.boosts })}</li>
        {#if rank.rerollTokens}<li>{t('ranks.reroll')}</li>{/if}
      </ul>
    {/if}

    {#if reveal}
      <div class="btn-row">
        <button type="button" class="btn btn-primary" id="revealNext" onclick={onclose}>
          {reveal.more ? t('reveal.next', { count: reveal.more }) : t('reveal.done')}
        </button>
      </div>
    {/if}
  </div>
</Modal>
