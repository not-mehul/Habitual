<script lang="ts">
  // A date field shaped like an input that opens a calendar (style.md §8.6,
  // pickers): it never opens the system's own date picker, and changes
  // nothing until Choose.
  import { addDays, daysInMonth, makeDate, parts, weekday, type LocalDate } from '../../domain/dates';
  import { longDate, monthLong, t, weekdayShort } from '../../i18n';
  import Icon from './Icon.svelte';
  import Modal from './Modal.svelte';

  interface Props {
    value: LocalDate | null;
    /** The earliest day that can be picked. */
    min?: LocalDate;
    id?: string;
    placeholder?: string;
    onchange: (value: LocalDate) => void;
  }

  let { value, min, id, placeholder, onchange }: Props = $props();
  let open = $state(false);
  let picked = $state<LocalDate | null>(null);
  let view = $state({ year: 2026, month: 1 });

  function show() {
    picked = value ?? min ?? null;
    const p = parts(picked ?? min ?? makeDate(new Date().getFullYear(), new Date().getMonth() + 1, 1));
    view = { year: p.year, month: p.month };
    open = true;
  }
  function shift(by: number) {
    let { year, month } = view;
    month += by;
    if (month < 1) {
      month = 12;
      year--;
    } else if (month > 12) {
      month = 1;
      year++;
    }
    view = { year, month };
  }
  // Monday-first weeks, padded to whole rows.
  const cells = $derived.by(() => {
    const first = makeDate(view.year, view.month, 1);
    const lead = (weekday(first) + 6) % 7;
    const days = daysInMonth(view.year, view.month);
    const out: (LocalDate | null)[] = Array.from({ length: lead }, () => null);
    for (let d = 0; d < days; d++) out.push(addDays(first, d));
    while (out.length % 7) out.push(null);
    return out;
  });
  const heads = [1, 2, 3, 4, 5, 6, 0].map(weekdayShort);
</script>

<button type="button" class="input picker-field" {id} onclick={show}>
  <Icon name="calendar" />
  {#if value}<span class="picker-value">{longDate(value)}</span>{:else}<span class="picker-placeholder">{placeholder ?? t('date.pick')}</span>{/if}
</button>

{#if open}
  <Modal title={t('date.title')} closeLabel={t('action.close')} onclose={() => (open = false)}>
    <div class="year-nav">
      <button type="button" class="btn-icon" aria-label={t('date.previous')} onclick={() => shift(-1)}><Icon name="chevronLeft" /></button>
      <p class="t-card-title">{monthLong(view.month)} {view.year}</p>
      <button type="button" class="btn-icon" aria-label={t('date.next')} onclick={() => shift(1)}><Icon name="chevronRight" /></button>
    </div>
    <div class="calendar-grid" role="grid">
      {#each heads as h (h)}<span class="calendar-head" aria-hidden="true">{h}</span>{/each}
      {#each cells as cell, i (i)}
        {#if cell}
          <button
            type="button"
            class="calendar-day"
            data-date={cell}
            disabled={!!min && cell < min}
            aria-pressed={cell === picked}
            aria-label={longDate(cell)}
            onclick={() => (picked = cell)}>{parts(cell).day}</button
          >
        {:else}
          <span></span>
        {/if}
      {/each}
    </div>
    <div class="btn-row">
      <button type="button" class="btn btn-muted" onclick={() => (open = false)}>{t('action.cancel')}</button>
      <button
        type="button"
        class="btn btn-primary"
        disabled={!picked}
        onclick={() => {
          if (picked) onchange(picked);
          open = false;
        }}>{t('date.choose')}</button
      >
    </div>
  </Modal>
{/if}
