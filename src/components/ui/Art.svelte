<script lang="ts" module>
  let next = 0;
</script>

<script lang="ts">
  // One medal or rank emblem (src/art), at any size. A locked piece is
  // dimmed (a hidden one struck in stone); `progress` draws how far there is
  // to go round it.
  import { badgeArt, rankArt } from '../../art/art';
  import type { Achievement } from '../../domain/achievements';
  import type { Rank } from '../../domain/progression';

  type Props = { size?: number; locked?: boolean; progress?: number; class?: string } & ({ badge: Achievement; rank?: never } | { rank: Rank; badge?: never });

  let { badge, rank, size = 64, locked = false, progress, class: extra = '' }: Props = $props();
  next += 1;
  const uid = `art${next}-`;
  // Under 96px the ribbon's lettering is too small to read: the piece goes without.
  const ribbon = $derived(size >= 96);
  const svg = $derived(badge ? badgeArt(badge, { locked, uid, ribbon }) : rankArt(rank!, { locked, uid, ribbon }));
  const ring = $derived(locked && progress !== undefined && progress > 0 ? Math.min(1, progress) : null);
</script>

<span class="art-piece {extra}" class:is-locked={locked} style:width="{size}px" style:height="{size}px" aria-hidden="true">
  <!-- eslint-disable-next-line svelte/no-at-html-tags -- built from our own constants in src/art, never from input -->
  {@html svg}
  {#if ring !== null}
    <svg class="art-ring" viewBox="0 0 120 120">
      <circle cx="60" cy="60" r="58" pathLength="100" class="art-ring-track" />
      <circle cx="60" cy="60" r="58" pathLength="100" class="art-ring-fill" stroke-dasharray="{ring * 100} 100" />
    </svg>
  {/if}
</span>
