<!--
  Pied d'un graphique : date de synchronisation de la table et, si le serveur a vidé des cellules qu'il ne savait pas
  lire (values=clean), combien. Sans cette ligne, un montant mal saisi dans la feuille disparaîtrait sans explication.
-->
<template>
  <span v-if="synced" class="text-ink-3">{{ synced }}</span>
  <span v-if="invalid" class="text-danger" data-testid="invalid-cells">{{ invalid }}</span>
</template>

<script setup>
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'
import { formatDateTime } from '../../lib/format.js'

const { t } = useI18n()

const props = defineProps({
  table: { type: String, required: true }, // nom de l'onglet
  data: { type: Object, default: null }, // table de l'API
})

const synced = computed(() =>
  props.data?.synced_at ? t('chartUi.tableSynced', { table: props.table, date: formatDateTime(props.data.synced_at) }) : '',
)

const invalid = computed(() => {
  const count = props.data?.invalid_cells ?? 0
  return count > 0 ? t('chartUi.invalidCells', { count, table: props.table }, count) : ''
})
</script>
