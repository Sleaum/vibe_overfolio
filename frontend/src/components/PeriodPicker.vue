<!--
  Choix de la période d'une page mois par mois (Flow, Performance) : année (liste), mois de début et de fin (curseur
  à deux poignées), libellé « janv. 2026 → sept. 2026 » et bouton « Toute l'année » / « Toute la période ».
  État et adresse : composables/usePeriod.js. Props : `years`, `year`, `months`, `range` ; `id` : id de la liste des
  années. Événements : `year` (année choisie, '' = toutes), `months` ({ from, to }, ou null pour tout).
-->
<template>
  <div>
    <div class="flex flex-wrap items-end justify-between gap-x-6 gap-y-3">
      <div v-if="years.length > 1">
        <label :for="id" class="block text-sm font-medium text-ink-2">{{ t('flowPage.period') }}</label>
        <AppSelect :id="id" :model-value="year" class="mt-1" @update:model-value="emit('year', $event)">
          <option value="">{{ t('flowPage.allYears') }}</option>
          <option v-for="option in years" :key="option" :value="option">{{ option }}</option>
        </AppSelect>
      </div>
      <div v-if="months.length > 1" class="flex flex-wrap items-center gap-x-4 gap-y-2">
        <p class="font-medium text-ink" aria-live="polite" data-testid="month-range-label">
          {{ formatMonthKey(range.from) }} → {{ formatMonthKey(range.to) }}
        </p>
        <AppButton v-if="range.limited" variant="secondary" size="sm" @click="emit('months', null)">
          {{ year ? t('flowPage.wholeYear') : t('flowPage.wholePeriod') }}
        </AppButton>
      </div>
    </div>
    <MonthRangeSlider v-if="months.length > 1" class="mt-4" :months="months" :from="range.from" :to="range.to" @change="emit('months', $event)" />
  </div>
</template>

<script setup>
import { useI18n } from 'vue-i18n'
import AppButton from './ui/AppButton.vue'
import AppSelect from './ui/AppSelect.vue'
import MonthRangeSlider from './ui/MonthRangeSlider.vue'
import { formatMonthKey } from '../lib/format.js'

defineProps({
  id: { type: String, required: true },
  years: { type: Array, required: true },
  year: { type: String, required: true },
  months: { type: Array, required: true },
  range: { type: Object, required: true },
})
const emit = defineEmits(['year', 'months'])
const { t } = useI18n()
</script>
