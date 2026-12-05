<script lang="ts">
  // The heading over a list or panel: a title, an optional count, and
  // anything else small (`extra`). Given `ontoggle` it becomes the button that
  // folds the list below it, with a chevron and aria-expanded.
  import type { Snippet } from 'svelte';
  import type { IconName } from '../../domain/icons';
  import Icon from './Icon.svelte';

  type Props = {
    title: string;
    count?: string | number;
    level?: 'h2' | 'h3';
    icon?: IconName;
    id?: string;
    open?: boolean;
    ontoggle?: () => void;
    extra?: Snippet;
    /** `danger` turns the count red: the one alarm on a quiet list. */
    tone?: 'danger';
  };
  let { title, count, level = 'h3', icon, id, open = false, ontoggle, extra, tone }: Props = $props();
</script>

{#snippet body()}
  {#if icon}<Icon name={icon} size={16} />{/if}{title}{#if count !== undefined}<span class="badge" class:is-danger={tone === 'danger'}>{count}</span>{/if}{@render extra?.()}
{/snippet}

{#if ontoggle}
  <button type="button" class="list-head list-toggle" {id} aria-expanded={open} onclick={ontoggle}>
    {@render body()}<Icon name="chevronDown" class={open ? 'is-open' : ''} />
  </button>
{:else}
  <svelte:element this={level} class="list-head" {id}>{@render body()}</svelte:element>
{/if}
