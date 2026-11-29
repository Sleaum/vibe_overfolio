<!--
  Page « Portfolio Flow » (/charts/flow) : l'historique du patrimoine mois par mois, en sept graphiques sur une seule page.
  Les graphiques viennent de lib/charts (FLOW_CHARTS). Réglages de toute la page, sous le titre :
  - devises de « Patrimoine par devise » (la devise d'affichage de l'en-tête en est la principale) ;
  - année (?annee=2026) : ne garde que les relevés et les mouvements de cette année-là, comme les pages 2024, 2025 et
    2026 de l'ancien rapport Data Studio ;
  - mois de début et de fin (?de=2026-03&a=2026-09), dans l'année choisie ou sur toute la période, sauf pour
    « Patrimoine et tendance ».
-->
<template>
  <div>
    <header class="max-w-3xl">
      <h1 class="text-h2 text-ink">{{ t('pages.flow') }}{{ year ? ` ${year}` : '' }}</h1>
      <p class="mt-3 text-lead text-ink-2">
        {{ t('flowPage.lead') }}
      </p>
    </header>

    <!-- Réglages de toute la page : devises, puis période (année et mois) -->
    <section
      v-if="currencies || years.length > 1 || months.length > 1"
      class="mt-8 space-y-4 rounded-xl border border-line bg-paper p-4 shadow-soft sm:p-6"
      :aria-label="t('flowPage.settings')"
      data-testid="flow-settings"
    >
      <CurrencyPicker
        v-if="currencies"
        :available="currencies.available"
        :selected="currencies.selected"
        :more="currencies.more"
        @changed="reloadHistory"
      />
      <div v-if="years.length > 1 || months.length > 1" :class="{ 'border-t border-line pt-4': currencies }">
        <div class="flex flex-wrap items-end justify-between gap-x-6 gap-y-3">
          <div v-if="years.length > 1">
            <label for="annee" class="block text-sm font-medium text-ink-2">{{ t('flowPage.period') }}</label>
            <select
              id="annee"
              :value="year"
              class="mt-1 rounded-lg border border-line-strong bg-paper px-3 py-2 text-ink focus:outline-none focus-visible:ring-2 focus-visible:ring-accent"
              @change="setYear($event.target.value)"
            >
              <option value="">{{ t('flowPage.allYears') }}</option>
              <option v-for="option in years" :key="option" :value="option">{{ option }}</option>
            </select>
          </div>
          <div v-if="months.length > 1" class="flex flex-wrap items-center gap-x-4 gap-y-2">
            <p class="font-medium text-ink" aria-live="polite" data-testid="month-range-label">
              {{ formatMonthKey(range.from) }} → {{ formatMonthKey(range.to) }}
            </p>
            <AppButton v-if="range.limited" variant="secondary" size="sm" @click="setMonths(null)">
              {{ year ? t('flowPage.wholeYear') : t('flowPage.wholePeriod') }}
            </AppButton>
          </div>
        </div>
        <MonthRangeSlider
          v-if="months.length > 1"
          class="mt-4"
          :months="months"
          :from="range.from"
          :to="range.to"
          @change="setMonths"
        />
      </div>
    </section>
    <p v-if="periodNote" class="mt-4 max-w-3xl text-sm text-ink-2" aria-live="polite">
      {{ periodNote }}
    </p>
    <ChartGroup ref="group" class="mt-10" :charts="FLOW_CHARTS" :transform="year || range.limited ? onlyPeriod : null" />

    <i18n-t keypath="flowPage.footer" tag="p" scope="global" class="mt-12 max-w-2xl border-t border-line pt-6 text-ink-2">
      <template #sheet>
        <router-link to="/googlesheet" class="font-semibold text-accent underline underline-offset-4 hover:text-accent-hover">GoogleSheet</router-link>
      </template>
      <template #snapshot>
        <router-link to="/charts/snapshot" class="font-semibold text-accent underline underline-offset-4 hover:text-accent-hover">{{ t('pages.snapshot') }}</router-link>
      </template>
    </i18n-t>
  </div>
</template>

<script setup>
import { useI18n } from 'vue-i18n'
import { computed, ref } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import ChartGroup from '../components/charts/ChartGroup.vue'
import CurrencyPicker from '../components/charts/CurrencyPicker.vue'
import AppButton from '../components/ui/AppButton.vue'
import MonthRangeSlider from '../components/ui/MonthRangeSlider.vue'
import { availableCurrencies, selectedCurrencies } from '../lib/currencies.js'
import { filterByMonths, filterByYear, monthsOf, yearsOf } from '../lib/charts/flowData.js'
import { FLOW_CHARTS } from '../lib/charts/index.js'
import { formatMonthKey } from '../lib/format.js'

const { t } = useI18n()
const route = useRoute()
const router = useRouter()
const group = ref(null)

// La table history est déjà chargée par les graphiques (mois prochain compris) : années, mois et devises en viennent
const history = computed(() => group.value?.tableOf('history')?.data?.value)
const years = computed(() => yearsOf(history.value))
const year = computed(() => {
  const asked = String(route.query.annee ?? '')
  return /^\d{4}$/.test(asked) ? asked : ''
})
const months = computed(() => monthsOf(history.value, year.value))

// Mois de début et de fin (?de=2026-03&a=2026-09) : un mois absent de la période choisie est ignoré
const range = computed(() => {
  const list = months.value
  const asked = (key) => {
    const value = String(route.query[key] ?? '')
    return list.includes(value) ? value : ''
  }
  const [first, last] = [list[0] ?? '', list[list.length - 1] ?? '']
  let [from, to] = [asked('de') || first, asked('a') || last]
  if (from > to) [from, to] = [to, from]
  return { from, to, limited: Boolean(list.length) && (from !== first || to !== last) }
})

// Changer d'année remet les mois à toute l'année
const setYear = (value) => router.replace({ query: { ...route.query, annee: value || undefined, de: undefined, a: undefined } })
function setMonths(chosen) {
  const list = months.value
  const full = !chosen || (chosen.from === list[0] && chosen.to === list[list.length - 1])
  router.replace({ query: { ...route.query, de: full ? undefined : chosen.from, a: full ? undefined : chosen.to } })
}

// « Patrimoine et tendance » (allMonths) garde toute l'année choisie : une tendance sur quelques mois ne dirait rien
const onlyPeriod = (table, spec) => {
  const byYear = filterByYear(table, year.value)
  return spec.allMonths || !range.value.limited ? byYear : filterByMonths(byYear, range.value.from, range.value.to)
}

const periodNote = computed(() => {
  if (range.value.limited) {
    const params = { from: formatMonthKey(range.value.from), to: formatMonthKey(range.value.to), year: year.value }
    return t(year.value ? 'flowPage.monthsNoteYear' : 'flowPage.monthsNote', params)
  }
  return year.value ? t('flowPage.yearNote', { year: year.value }) : ''
})

// Devises de « Patrimoine par devise », choisies pour toute la page ; la devise d'affichage de l'en-tête est la
// principale, celle des autres graphiques
const currencies = computed(() => {
  if (!history.value) return null
  const { shown, more } = availableCurrencies(history.value)
  if (!shown.length) return null
  return { available: shown.map((item) => item.code), selected: selectedCurrencies(shown), more }
})

// Une devise ajoutée arrive en colonne : recharger toutes les versions de history
const reloadHistory = () =>
  Object.entries(group.value?.tables ?? {})
    .filter(([key]) => key.split('+')[0] === 'history')
    .forEach(([, table]) => table.reload())
</script>
