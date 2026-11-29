<script lang="ts">
  // A number picked with − and + (style.md principle 5: pick, don't type),
  // with the value in the serif between them.
  import Icon from './Icon.svelte';

  interface Props {
    value: number;
    min: number;
    max: number;
    step?: number;
    /** The accessible name of the group, e.g. "Minutes". */
    label: string;
    /** Shown after the number: "min", "days". */
    unit?: string;
    id?: string;
    onchange: (value: number) => void;
  }

  let { value, min, max, step = 1, label, unit = '', id, onchange }: Props = $props();
  const set = (next: number) => onchange(Math.min(max, Math.max(min, next)));
</script>

<div class="stepper" role="group" aria-label={label} {id}>
  <button type="button" class="btn-icon stepper-btn" aria-label="−{step}" disabled={value <= min} onclick={() => set(value - step)}><Icon name="minus" /></button>
  <output class="stepper-value" aria-live="polite">{value}{#if unit}<span class="stepper-unit">{unit}</span>{/if}</output>
  <button type="button" class="btn-icon stepper-btn" aria-label="+{step}" disabled={value >= max} onclick={() => set(value + step)}><Icon name="plus" /></button>
</div>
