<script lang="ts">
  // Step 1: the task's name and its skill.
  import { Select } from 'dusk-dawn';
  import { t } from '../../i18n';
  import { habitual } from '../../state/habitual.svelte';
  import { ui } from '../../state/ui.svelte';
  import Icon from '../ui/Icon.svelte';
  import type { TaskDraft } from './draft.svelte';

  let { draft }: { draft: TaskDraft } = $props();
  const skillOptions = $derived(habitual.skills.map((s) => ({ value: s.id, label: s.name })));
</script>

<div class="field">
  <label class="t-field-label" for="taskTitle">{t('form.title')}</label>
  <input class="input" id="taskTitle" bind:value={draft.title} maxlength="120" enterkeyhint="next" placeholder={t('form.titlePlaceholder')} />
</div>
<div class="field">
  <span class="t-field-label" id="taskSkillLabel">{t('task.skill')}</span>
  {#if skillOptions.length}
    <Select id="taskSkill" labelledby="taskSkillLabel" value={draft.skillId} options={skillOptions} onchange={(v) => (draft.skillId = v)} />
  {:else}
    <p class="field-hint">{t('form.noSkills')}</p>
  {/if}
  <button type="button" class="link-action" onclick={() => (ui.skillForm = { mode: 'create' })}><Icon name="plus" size={14} />{t('skill.new')}</button>
</div>
