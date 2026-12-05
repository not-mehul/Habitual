<script lang="ts">
  // A short explanation behind a small chip: what it is, how many, and how
  // they come and go.
  import type { IconName } from '../../domain/icons';
  import Icon from './Icon.svelte';
  import Sheet from './Sheet.svelte';

  type Props = { title: string; icon: IconName; value: string; text: string; onclose: () => void };
  let { title, icon, value, text, onclose }: Props = $props();
</script>

<Sheet {title} {onclose}>
  <div class="info-sheet">
    <p class="info-value"><Icon name={icon} size={28} /><span class="t-stat tabular">{value}</span></p>
    <p class="t-body-small">{text}</p>
  </div>
</Sheet>
