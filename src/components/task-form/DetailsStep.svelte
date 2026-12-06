<script lang="ts">
  // Step 5: the checklist, up to three reminders and notes.
  import { TimeField, reorder } from 'dusk-dawn';
  import { MAX_REMINDERS } from '../../domain/engine-input';
  import { t } from '../../i18n';
  import Icon from '../ui/Icon.svelte';
  import type { TaskDraft } from './draft.svelte';

  let { draft }: { draft: TaskDraft } = $props();
</script>

<div class="field">
  <span class="t-field-label">{t('task.checklist')}</span>
  {#if draft.subTasks.length}
    <!-- Drag a step by its grip, or focus the grip and press ↑ ↓; the buttons stay (style.md §8.26). -->
    <ul class="sub-editor" use:reorder={{ onmove: (from, to) => draft.moveSub(from, to) }}>
      {#each draft.subTasks as sub, i (sub.id)}
        <li>
          <button type="button" class="btn-icon dd-grip" aria-label={t('form.moveSub', { n: i + 1 })}><Icon name="grip" /></button>
          <input class="input" bind:value={sub.title} aria-label={t('form.subTask', { n: i + 1 })} />
          <button type="button" class="btn-icon" aria-label={t('action.moveUp')} disabled={i === 0} onclick={() => draft.moveSub(i, i - 1)}><Icon name="arrowUp" /></button>
          <button type="button" class="btn-icon" aria-label={t('action.moveDown')} disabled={i === draft.subTasks.length - 1} onclick={() => draft.moveSub(i, i + 1)}><Icon name="arrowDown" /></button>
          <button type="button" class="btn-icon" aria-label={t('action.remove')} onclick={() => draft.removeSub(sub.id)}><Icon name="x" /></button>
        </li>
      {/each}
    </ul>
  {/if}
  <div class="sub-add">
    <input
      class="input"
      id="newSubTask"
      bind:value={draft.newSub}
      placeholder={t('form.subPlaceholder')}
      enterkeyhint="done"
      onkeydown={(e) => {
        if (e.key === 'Enter') {
          e.preventDefault();
          draft.addSub();
        }
      }}
    />
    <button type="button" class="btn btn-muted" disabled={!draft.newSub.trim()} onclick={() => draft.addSub()}>{t('action.add')}</button>
  </div>
</div>
{#if draft.mode !== 'REPEATABLE_ANYTIME'}
  <div class="field">
    <span class="t-field-label" id="reminderLabel">{t('form.reminders')}</span>
    {#each draft.reminders as time, i (i)}
      <div class="sub-add">
        <TimeField id={i === 0 ? 'reminderTime' : `reminderTime${i + 1}`} value={time} label={t('form.reminderN', { n: i + 1 })} onchange={(v: string) => (draft.reminders = draft.reminders.map((x, j) => (j === i ? v || x : x)))} />
        <button type="button" class="btn btn-muted" onclick={() => (draft.reminders = draft.reminders.filter((_, j) => j !== i))}>{t('action.remove')}</button>
      </div>
    {/each}
    {#if draft.reminders.length < MAX_REMINDERS}
      <button type="button" class="btn btn-muted" id="addReminder" onclick={() => draft.addReminder()}>{t(draft.reminders.length ? 'form.addAnotherReminder' : 'form.addReminder')}</button>
    {/if}
    <p class="field-hint">{t('form.reminderHint')}</p>
  </div>
{/if}
<div class="field">
  <label class="t-field-label" for="taskNotes">{t('form.notes')}</label>
  <textarea class="textarea" id="taskNotes" bind:value={draft.notes} rows="3" placeholder={t('form.notesPlaceholder')}></textarea>
</div>
