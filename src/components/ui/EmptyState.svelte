<script lang="ts">
  // style.md §8.14, "Nothing here yet": a dashed panel, an icon, a title, one
  // line on what goes here, and one button to add the first one.
  import { ICONS, type IconName } from '../../domain/icons';

  interface Props {
    icon: IconName;
    title: string;
    text: string;
    action?: string;
    onaction?: () => void;
  }

  let { icon, title, text, action, onaction }: Props = $props();
</script>

<div class="empty-state">
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
    {#each ICONS[icon] as [tag, attrs], i (i)}<svelte:element this={tag} {...attrs} />{/each}
  </svg>
  <p class="empty-title">{title}</p>
  <p class="empty-text">{text}</p>
  {#if action && onaction}
    <button type="button" class="btn btn-secondary" onclick={onaction}>{action}</button>
  {/if}
</div>
