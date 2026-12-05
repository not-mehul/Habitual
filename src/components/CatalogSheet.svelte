<script lang="ts">
  // Add from catalog: any starter task not added yet.
  import { t } from '../i18n';
  import { fail } from '../lib/actions';
  import { habitual } from '../state/habitual.svelte';
  import { ui } from '../state/ui.svelte';
  import Sheet from './ui/Sheet.svelte';
  import CatalogPicker from './CatalogPicker.svelte';

  const added = $derived(new Set(habitual.doc.tasks.map((task) => task.catalogKey).filter((k): k is string => !!k)));
  let selected = $state(new Set<string>());
  const close = () => (ui.catalogOpen = false);

  async function add() {
    try {
      const r = await habitual.addFromCatalog([...selected]);
      ui.notify(t('catalog.added', { count: r.tasks }), 'success');
      close();
    } catch (err) {
      fail(err);
    }
  }
</script>

<Sheet title={t('catalog.title')} onclose={close}>
  {#snippet footer()}
    <button type="button" class="btn btn-muted" onclick={close}>{t('action.cancel')}</button>
    <button type="button" class="btn btn-primary" id="addCatalog" disabled={selected.size === 0} onclick={add}>{t('catalog.add', { count: selected.size })}</button>
  {/snippet}
  <p class="t-hint">{t('catalog.hint')}</p>
  <CatalogPicker {added} {selected} onchange={(s) => (selected = s)} />
</Sheet>
