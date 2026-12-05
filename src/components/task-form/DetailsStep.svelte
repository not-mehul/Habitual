<script lang="ts">
  // Step 5: the checklist, a reminder and notes.
  import { TimeField } from 'dusk-dawn';
  import { t } from '../../i18n';
  import Icon from '../ui/Icon.svelte';
  import type { TaskDraft } from './draft.svelte';

  let { draft }: { draft: TaskDraft } = $props();
</script>

<div class="field">
  <span class="t-field-label">{t('task.checklist')}</span>
  {#if draft.subTasks.length}
    <ul class="sub-editor">
      {#each draft.subTasks as sub, i (sub.id)}
        <li>
          <input class="input" bind:value={sub.title} aria-label={t('form.subTask', { n: i + 1 })} />
          <button type="button" class="btn-icon" aria-label={t('action.moveUp')} disabled={i === 0} onclick={() => draft.moveSub(i, -1)}><Icon name="arrowUp" /></button>
          <button type="button" class="btn-icon" aria-label={t('action.moveDown')} disabled={i === draft.subTasks.length - 1} onclick={() => draft.moveSub(i, 1)}><Icon name="arrowDown" /></button>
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
    <span class="t-field-label" id="reminderLabel">{t('form.reminder')}</span>
    {#if draft.reminder}
      <div class="sub-add">
        <TimeField id="reminderTime" value={draft.reminder} label={t('form.reminder')} onchange={(v: string) => (draft.reminder = v)} />
        <button type="button" class="btn btn-muted" onclick={() => (draft.reminder = null)}>{t('action.remove')}</button>
      </div>
    {:else}
      <button type="button" class="btn btn-muted" id="addReminder" onclick={() => (draft.reminder = '09:00')}>{t('form.addReminder')}</button>
    {/if}
    <p class="field-hint">{t('form.reminderHint')}</p>
  </div>
{/if}
<div class="field">
  <label class="t-field-label" for="taskNotes">{t('form.notes')}</label>
  <textarea class="textarea" id="taskNotes" bind:value={draft.notes} rows="3" placeholder={t('form.notesPlaceholder')}></textarea>
</div>
