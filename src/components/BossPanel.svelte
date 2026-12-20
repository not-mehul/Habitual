<script lang="ts">
  // The Boss Project (build guide §7): the dreaded Hard task chosen for the
  // week, worth 2.5× XP if beaten inside its 168 hours. Its HP is its
  // checklist still undone. A thin red edge marks it; the title opens it,
  // and the timer is its one button.
  import { bossHP, bossSecondsLeft, canReroll } from '../domain/boss';
  import { BOSS_MULTIPLIER } from '../domain/progression';
  import { t } from '../i18n';
  import { reroll, startTimer } from '../lib/actions';
  import { habitual } from '../state/habitual.svelte';
  import { ui } from '../state/ui.svelte';
  import Icon from './ui/Icon.svelte';
  import { flourishOn, panel } from '../lib/motion';

  const task = $derived(habitual.bossTask);
  const skill = $derived(task ? habitual.skill(task.skillId) : undefined);
  // Minutes are enough here; the habitual.now tick refreshes it.
  const left = $derived(bossSecondsLeft(habitual.boss, habitual.now));
  const days = $derived(Math.floor(left / 86_400));
  const hours = $derived(Math.floor((left % 86_400) / 3600));
  const hp = $derived(task ? bossHP(task) : 100);
  const tokens = $derived(habitual.profile.tokens.rerollTokens);
</script>

{#if task}
  <section class="panel boss-panel" aria-labelledby="bossTitle" id="bossPanel" in:panel out:panel={{ out: true }}>
    <div class="boss-head" use:flourishOn={{ value: task.id, play: 'flip', when: 'change' }}>
      <span class="skill-icon is-boss" aria-hidden="true" use:flourishOn={{ value: hp, play: 'wiggle', when: 'down' }}><Icon name="swords" size={22} /></span>
      <div class="boss-text">
        <p class="eyebrow">{t('boss.eyebrow')} · {BOSS_MULTIPLIER}× XP</p>
        <h2 class="t-card-title"><button type="button" class="boss-open" id="bossOpen" onclick={() => (ui.taskId = task.id)}><span id="bossTitle">{task.title}</span></button></h2>
        <p class="task-meta">
          {#if skill}<span>{skill.name}</span>{/if}
          <span class:is-overdue={left < 86_400}>{days ? t('boss.leftDays', { days, hours }) : t('boss.leftHours', { count: hours })}</span>
        </p>
      </div>
    </div>
    <div class="field">
      <span class="t-field-label">{t('boss.hp')}</span>
      <div class="meter boss-hp" role="meter" aria-label={t('boss.hp')} aria-valuemin={0} aria-valuemax={100} aria-valuenow={hp}>
        <div class="meter-fill" style:width="{hp}%"></div>
      </div>
      <p class="field-hint">{task.subTasks.length ? t('boss.hpHint', { hp }) : t('boss.hpNoChecklist')}</p>
    </div>
    <div class="boss-foot">
      {#if canReroll(habitual.doc)}
        <button type="button" class="btn btn-muted" id="bossReroll" title={t('boss.reroll', { count: tokens })} onclick={() => void reroll()}>
          <Icon name="dice" />{t('boss.rerollShort', { count: tokens })}
        </button>
      {:else if tokens > 0}
        <p class="field-hint">{t('boss.noOther')}</p>
      {/if}
      <button type="button" class="btn btn-secondary" id="bossTimer" onclick={() => void startTimer(task)}>{t('timer.start')}</button>
    </div>
  </section>
{:else if habitual.boss.awaitingHardTask}
  <div class="notice" role="status" id="bossAwaiting">
    <Icon name="swords" />
    <span class="notice-text">
      <span class="notice-title">{t('boss.awaitingTitle')}</span>
      <span class="notice-detail">{t('boss.awaitingDetail')}</span>
    </span>
  </div>
{/if}
