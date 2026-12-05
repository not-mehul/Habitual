<script lang="ts">
  // One badge on a shelf or in a grid (ul.medal-grid > li): its art, its
  // name and, below, where it stands. Opens the badge's card when pressed.
  import type { Achievement } from '../../domain/achievements';
  import Art from './Art.svelte';

  type Props = { badge: Achievement; title?: string; state?: string; locked?: boolean; progress?: number; won?: boolean; size?: number; onclick: () => void };
  let { badge, title = badge.title, state, locked = false, progress, won = false, size = 72, onclick }: Props = $props();
</script>

<button type="button" class="medal dd-pressable" class:is-won={won} {onclick}>
  <Art {badge} {locked} {progress} {size} />
  <span class="medal-title">{title}</span>
  {#if state !== undefined}<span class="medal-state tabular">{state}</span>{/if}
</button>
