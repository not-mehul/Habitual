<script lang="ts">
  // Habitual's idle toy: a tally. Each press scratches a stroke, the fifth
  // crosses the four; keep it up to twenty-one, the days a habit is said to
  // take, and it is an easter egg.
  import { play } from 'dusk-dawn';
  import { cheer, hatch } from '../lib/delight';
  import { t } from '../i18n';

  const HABIT = 21;

  let marks = $state(0);
  let toy = $state<HTMLButtonElement>();
  // The strokes of the group of five being made: 1–4 upright, 5 the cross.
  const inGroup = $derived(marks === 0 ? 0 : ((marks - 1) % 5) + 1);
  const STROKES = [6, 10, 14, 18];

  function scratch() {
    marks += 1;
    if (marks === HABIT) {
      play(toy, 'tada');
      cheer(toy, { count: 36, spread: 0.6 });
      hatch('tally', t('egg.tally'));
    }
  }
</script>

<button type="button" class="idle-toy" bind:this={toy} aria-label={t('idle.tally')} onclick={scratch}>
  <svg viewBox="0 0 24 24" aria-hidden="true">
    {#each STROKES as x, i (x)}
      {#if i < Math.min(inGroup, 4)}<path class="stroke" d="M{x} 5v14" />{/if}
    {/each}
    {#if inGroup === 5}<path class="stroke cross" d="M3 16 21 8" />{/if}
    {#if inGroup === 0}<path class="faint" d="M6 5v14M10 5v14M14 5v14M18 5v14" />{/if}
  </svg>
</button>
<p class="idle-line" aria-live="polite">
  {marks === 0 ? t('idle.hint') : marks >= HABIT ? t('idle.habit', { count: marks }) : t('idle.day', { count: marks })}
</p>

<style>
  .stroke {
    stroke-dasharray: 20;
    animation: scratch 220ms var(--ease-standard, ease-out) both;
  }
  .cross {
    stroke-dasharray: 22;
  }
  .faint {
    opacity: 0.25;
  }
  @keyframes scratch {
    from {
      stroke-dashoffset: 20;
    }
  }
  @media (prefers-reduced-motion: reduce) {
    .stroke {
      animation: none;
    }
  }
</style>
