<script lang="ts">
  // A bar list (style.md §8.15): label on the left, a 4px bar in
  // --series-1, the value in mono on the right. One series, so no legend:
  // the heading names it, and every value is written out.
  interface Row {
    label: string;
    detail?: string;
    value: number;
    /** The value as written; defaults to the number. */
    text?: string;
  }
  let { rows, label, max }: { rows: readonly Row[]; label: string; max?: number } = $props();
  const top = $derived(max ?? Math.max(1, ...rows.map((r) => r.value)));
</script>

<ul class="bar-list" aria-label={label}>
  {#each rows as row, i (i)}
    <li class="bar-row">
      <span class="bar-label">
        <span class="bar-name">{row.label}</span>
        {#if row.detail}<span class="task-meta">{row.detail}</span>{/if}
      </span>
      <span class="bar-value tabular">{row.text ?? row.value}</span>
      <span class="bar-track" aria-hidden="true"><span class="bar-fill" style:width="{Math.max(0, Math.min(1, row.value / top)) * 100}%"></span></span>
    </li>
  {/each}
</ul>
