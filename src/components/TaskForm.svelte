<script lang="ts">
  import { draftChanged } from 'dusk-dawn';
  import { untrack } from 'svelte';
  // Making a task is a step flow, one question at a time (style.md §8.7);
  // editing one is a single form with the same fields. Each step is its own
  // component in task-form/, sharing one TaskDraft.
  import { t } from '../i18n';
  import { fail } from '../lib/actions';
  import { habitual } from '../state/habitual.svelte';
  import { ui, type TaskFormState } from '../state/ui.svelte';
  import { STEPS, STEP_TITLE, TaskDraft, type DraftAnswers, type Step } from './task-form/draft.svelte';
  import DetailsStep from './task-form/DetailsStep.svelte';
  import EffortStep from './task-form/EffortStep.svelte';
  import ScheduleStep from './task-form/ScheduleStep.svelte';
  import TimeStep from './task-form/TimeStep.svelte';
  import WhatStep from './task-form/WhatStep.svelte';
  import Sheet from './ui/Sheet.svelte';

  let { state: formState }: { state: TaskFormState } = $props();
  // The form is opened for one task or skill, and keeps its answers while open.
  const form = untrack(() => formState);
  const editing = form.mode === 'edit' ? habitual.task(form.taskId) : undefined;
  const draft = new TaskDraft(editing, (form.mode === 'create' ? form.skillId : undefined) ?? habitual.skills[0]?.id ?? '');
  const BODY = { what: WhatStep, effort: EffortStep, schedule: ScheduleStep, time: TimeStep, details: DetailsStep };

  let step = $state(0);
  const close = () => (ui.taskForm = null);

  // Closed half-filled, the draft goes with Undo, which reopens the form on it (style.md §8.12).
  const key = form.mode === 'edit' ? `task:${form.taskId}` : 'task:new';
  const blank = draft.snapshot();
  const back = ui.takeDraft<{ answers: DraftAnswers; step: number }>(key);
  if (back) {
    draft.restore(back.answers);
    step = back.step;
  }
  let saved = false;
  $effect(() => () => {
    const answers = draft.snapshot();
    if (saved || !draftChanged(blank, answers)) return;
    const at = step;
    ui.discarded(key, { answers, step: at }, () => (ui.taskForm = form));
  });

  async function save() {
    if (!draft.valid) return;
    try {
      saved = true;
      if (editing) {
        await habitual.updateTask(editing.id, draft.input());
        ui.notify(t('task.saved'), 'success');
      } else {
        const task = await habitual.createTask(draft.input());
        ui.notify(t('task.created', { title: draft.title.trim() }), 'success');
        ui.spotlight(`.task-row[data-task="${CSS.escape(task.id)}"]`);
      }
      close();
    } catch (err) {
      saved = false;
      fail(err);
    }
  }

  // A skill made from this form becomes its skill.
  $effect(() => {
    if (ui.newSkillId) {
      draft.skillId = ui.newSkillId;
      ui.newSkillId = null;
    }
  });
</script>

{#snippet stepBody(s: Step)}
  {@const Body = BODY[s]}
  <Body {draft} />
{/snippet}

<Sheet title={editing ? t('task.edit') : t('task.new')} onclose={close}>
  {#snippet footer()}
    {#if editing}
      <button type="button" class="btn btn-muted" onclick={close}>{t('action.cancel')}</button>
      <button type="submit" form="taskEditForm" class="btn btn-primary" id="saveTask" disabled={!draft.valid}>{t('task.save')}</button>
    {:else}
      {#if step === 0}
        <button type="button" class="btn btn-muted" onclick={close}>{t('action.cancel')}</button>
      {:else}
        <button type="button" class="btn btn-muted" onclick={() => (step -= 1)}>{t('action.back')}</button>
      {/if}
      {#if step < STEPS.length - 1}
        <button type="button" class="btn btn-primary" id="stepNext" disabled={!draft.stepValid(STEPS[step]!)} onclick={() => (step += 1)}>{t('action.next')}</button>
      {:else}
        <button type="button" class="btn btn-primary" id="saveTask" disabled={!draft.valid} onclick={() => void save()}>{t('task.save')}</button>
      {/if}
    {/if}
  {/snippet}
  {#if editing}
    <form
      id="taskEditForm"
      class="task-form"
      onsubmit={(e) => {
        e.preventDefault();
        void save();
      }}
    >
      {#each STEPS as s (s)}
        <section class="form-section">
          <h3 class="t-field-label form-section-head">{t(STEP_TITLE[s])}</h3>
          {@render stepBody(s)}
        </section>
      {/each}
    </form>
  {:else}
    <div class="step-rail" aria-hidden="true">
      {#each STEPS as s, i (s)}
        <button type="button" class="step-seg" class:is-done={i <= step} tabindex="-1" onclick={() => i < step && (step = i)} aria-label={t(STEP_TITLE[s])}></button>
      {/each}
    </div>
    <h3 class="t-sheet-question" id="stepQuestion">{t(STEP_TITLE[STEPS[step]!])}</h3>
    {@render stepBody(STEPS[step]!)}
  {/if}
</Sheet>
