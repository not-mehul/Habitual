<script lang="ts" module>
  import { ICONS, type IconName } from '../../domain/icons';

  // Each icon's Lucide name, so it plays its own motion when pressed
  // (startIconMotion, style.md §11.5): the name in kebab case, or as here.
  const LUCIDE: Partial<Record<IconName, string>> = {
    chart: 'chart-column',
    trash: 'trash-2',
    filter: 'list-filter',
    grip: 'grip-vertical',
  };
  const lucide = (name: IconName) => LUCIDE[name] ?? name.replace(/[A-Z]/g, (c) => `-${c.toLowerCase()}`);
</script>

<script lang="ts">

  interface Props {
    name: IconName;
    size?: number;
    /** Extra classes, for the shared styles that place an icon (e.g. "notice-chevron"). */
    class?: string;
  }

  let { name, size = 16, class: extra = '' }: Props = $props();
</script>

<svg class="icon {extra}" data-icon={lucide(name)} width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
  {#each ICONS[name] as [tag, attrs], i (i)}
    <svelte:element this={tag} {...attrs} />
  {/each}
</svg>

<style>
  .icon {
    flex-shrink: 0;
  }
</style>
