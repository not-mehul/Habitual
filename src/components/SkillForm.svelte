<script lang="ts">
  import { untrack } from 'svelte';
  // A skill's name, icon and freshness window: three questions, so one form.
  import { SKILL_ICONS, skillIcon } from '../domain/icons';
  import { t } from '../i18n';
  import { fail } from '../lib/actions';
  import { hatch, cheer } from '../lib/delight';
  import { habitual } from '../state/habitual.svelte';
  import { ui, type SkillFormState } from '../state/ui.svelte';
  import Icon from './ui/Icon.svelte';
  import Sheet from './ui/Sheet.svelte';
  import Stepper from './ui/Stepper.svelte';

  let { state: formState }: { state: SkillFormState } = $props();
  // The form is opened for one task or skill, and keeps its answers while open.
  const form = untrack(() => formState);
  const editing = form.mode === 'edit' ? habitual.skill(form.skillId) : undefined;
  let name = $state(editing?.name ?? '');
  let icon = $state(editing ? skillIcon(editing.icon) : 'star');
  let freshness = $state(editing?.freshnessWindowDays ?? 10);
  const close = () => (ui.skillForm = null);

  async function save() {
    const trimmed = name.trim();
    if (!trimmed) return;
    try {
      if (editing) {
        await habitual.updateSkill(editing.id, { name: trimmed, icon, freshnessWindowDays: freshness });
        ui.notify(t('skill.saved'), 'success');
      } else {
        const skill = await habitual.createSkill({ name: trimmed, icon, freshnessWindowDays: freshness });
        ui.newSkillId = skill.id;
        ui.notify(t('skill.created', { name: trimmed }), 'success');
      }
      close();
      // A contextual egg (style.md §11.3): the boulder rolls back down.
      if (/^sisyphus$/i.test(trimmed)) {
        cheer(null, { shapes: ['circle'], count: 24, spread: 0.7 });
        hatch('sisyphus', t('egg.sisyphus'));
      }
    } catch (err) {
      fail(err);
    }
  }
</script>

<Sheet title={editing ? t('skill.edit') : t('skill.new')} onclose={close}>
  {#snippet footer()}
    <button type="button" class="btn btn-muted" onclick={close}>{t('action.cancel')}</button>
    <button type="submit" form="skillForm" class="btn btn-primary" id="saveSkill" disabled={!name.trim()}>{t('skill.save')}</button>
  {/snippet}
  <form
    id="skillForm"
    class="task-form"
    onsubmit={(e) => {
      e.preventDefault();
      void save();
    }}
  >
    <div class="field">
      <label class="t-field-label" for="skillName">{t('skill.name')}</label>
      <input class="input" id="skillName" bind:value={name} maxlength="60" enterkeyhint="done" placeholder={t('skill.namePlaceholder')} />
    </div>
    <div class="field">
      <span class="t-field-label">{t('skill.icon')}</span>
      <div class="icon-grid" role="radiogroup" aria-label={t('skill.icon')}>
        {#each SKILL_ICONS as name (name)}
          <button type="button" class="icon-choice" role="radio" aria-checked={icon === name} aria-label={name} onclick={() => (icon = name)}><Icon {name} size={20} /></button>
        {/each}
      </div>
    </div>
    <div class="field">
      <span class="t-field-label">{t('skill.freshness')}</span>
      <Stepper id="freshnessStepper" value={freshness} min={3} max={30} label={t('skill.freshness')} unit={' ' + t('unit.days')} onchange={(v) => (freshness = v)} />
      <p class="field-hint">{t('skill.freshnessHint', { count: freshness })}</p>
    </div>
  </form>
</Sheet>
