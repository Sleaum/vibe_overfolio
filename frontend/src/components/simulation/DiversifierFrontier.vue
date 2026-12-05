<!--
  Frontière avec un actif diversifiant (page Parametric, sous la frontière efficiente) : actions, obligations et un
  troisième actif choisi par onglet. Ses paramètres sont préremplis (historique de la période choisie, ou hypothèses de
  départ) et se règlent au curseur ; le levier emprunte au taux sans risque + spread. Calculs : lib/diversifier.js ;
  graphique : lib/charts/diversifier.js. Réglages gardés le temps de la visite.
-->
<template>
  <section class="mt-8 rounded-xl border border-line bg-paper shadow-soft" aria-labelledby="titre-diversifiant">
    <header class="border-b border-line px-4 py-4 sm:px-6">
      <h2 id="titre-diversifiant" class="text-h3 text-ink">{{ t('parametricPage.diversifier.title') }}</h2>
      <p class="mt-1 max-w-3xl text-ink-2">{{ t('parametricPage.diversifier.lead') }}</p>
      <!-- Onglets : l'actif diversifiant -->
      <div role="tablist" :aria-label="t('parametricPage.diversifier.tabs')" class="mt-4 flex flex-wrap gap-1 border-b border-line">
        <button
          v-for="item in DIVERSIFIERS"
          :id="`div-tab-${item.key}`"
          :key="item.key"
          type="button"
          role="tab"
          :aria-selected="item.key === selected"
          aria-controls="div-panel"
          class="-mb-px rounded-t-md border-b-2 px-3 py-2 text-sm font-medium transition-colors duration-150"
          :class="item.key === selected ? 'border-accent text-ink' : 'border-transparent text-ink-2 hover:text-ink'"
          @click="select(item.key)"
        >
          {{ t(`parametricPage.diversifier.assets.${item.key}`) }}
        </button>
      </div>
    </header>

    <div id="div-panel" role="tabpanel" :aria-labelledby="`div-tab-${selected}`" class="p-4 sm:p-6">
      <p class="text-sm text-ink-3">{{ origin }}</p>

      <div class="mt-4 grid gap-x-8 gap-y-5 md:grid-cols-2">
        <label v-for="slider in assetSliders" :key="slider.key" class="block">
          <span class="flex items-baseline justify-between gap-3">
            <span class="text-sm font-medium text-ink">{{ slider.label }}</span>
            <span class="font-semibold tabular-nums text-ink">{{ slider.text }}</span>
          </span>
          <input
            type="range"
            :min="slider.min"
            :max="slider.max"
            :step="slider.step"
            :value="slider.value"
            class="mt-2 w-full accent-accent"
            @input="slider.set(Number($event.target.value))"
          />
        </label>
      </div>
      <button type="button" class="mt-3 text-sm font-semibold text-accent underline-offset-4 hover:underline" @click="reset">
        {{ t('parametricPage.diversifier.reset') }}
      </button>

      <div class="mt-6 grid gap-x-8 gap-y-5 border-t border-line pt-5 md:grid-cols-2">
        <div>
          <label class="flex items-center gap-2 text-sm font-medium text-ink">
            <input v-model="leverage" type="checkbox" class="h-4 w-4 accent-accent" />
            {{ t('parametricPage.diversifier.leverage') }}
          </label>
          <p class="mt-2 text-sm text-ink-2">{{ leverageText }}</p>
        </div>
        <div class="space-y-5">
          <label v-for="slider in rateSliders" :key="slider.key" class="block">
            <span class="flex items-baseline justify-between gap-3">
              <span class="text-sm font-medium text-ink">{{ slider.label }}</span>
              <span class="font-semibold tabular-nums text-ink">{{ slider.text }}</span>
            </span>
            <input
              type="range"
              :min="slider.min"
              :max="slider.max"
              :step="slider.step"
              :value="slider.value"
              :disabled="slider.disabled"
              class="mt-2 w-full accent-accent disabled:opacity-50"
              @input="slider.set(Number($event.target.value))"
            />
          </label>
          <p class="text-sm text-ink-2">
            {{ t('parametricPage.diversifier.borrowRate', { rate: percent(riskFree + spread), riskFree: percent(riskFree), spread: percent(spread) }) }}
          </p>
        </div>
      </div>

      <BaseChart class="mt-6" :option="option" :height="480" :min-width="560" :label="summary" />

      <dl v-if="model.tangent" class="mt-6 grid gap-4 sm:grid-cols-3 lg:grid-cols-6">
        <div v-for="kpi in tangentKpis" :key="kpi.label" class="rounded-lg border border-line bg-wash p-4">
          <dt class="text-sm text-ink-2">{{ kpi.label }}</dt>
          <dd class="mt-1 text-xl font-bold tabular-nums text-ink">{{ kpi.value }}</dd>
        </div>
      </dl>
      <p v-else class="mt-6 text-ink-2">{{ t('parametricPage.diversifier.noTangent') }}</p>
      <p class="mt-4 text-sm text-ink-3">{{ t('parametricPage.diversifier.note') }}</p>
    </div>
  </section>
</template>

<script setup>
import { computed, reactive, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import BaseChart from '../charts/BaseChart.vue'
import { DIVERSIFIERS, defaultRiskFree, diversifierDefaults, diversifierModel } from '../../lib/diversifier.js'
import { diversifierOption } from '../../lib/charts/diversifier.js'
import { formatDecimal2, percent } from '../../lib/format.js'
import { useTheme } from '../../composables/useTheme.js'
import { chartInk } from '../../lib/palette.js'

const props = defineProps({
  stats: { type: Object, required: true }, // seriesStats() de la période choisie (lib/parametric.js)
  range: { type: Array, required: true }, // [première année, dernière année]
})

const { t } = useI18n()
const theme = useTheme()

const selected = ref('gold')
const params = reactive({ mean: 0, vol: 0, corrStocks: 0, corrBonds: 0, historical: true })
const riskFree = ref(0)
const spread = ref(0.003)
const leverage = ref(true)

function reset() {
  Object.assign(params, diversifierDefaults(selected.value, props.stats))
}
function select(key) {
  selected.value = key
  reset()
}
// Nouvelle période : paramètres historiques et taux sans risque recalculés
watch(
  () => props.stats,
  (stats) => {
    reset()
    riskFree.value = defaultRiskFree(stats)
  },
  { immediate: true },
)

const round = (x, step) => Math.round(x / step) * step
const assetSliders = computed(() => [
  { key: 'mean', label: t('parametricPage.diversifier.mean'), min: -0.02, max: 0.3, step: 0.001, value: params.mean, text: percent(params.mean), set: (v) => (params.mean = round(v, 0.001)) },
  { key: 'vol', label: t('parametricPage.diversifier.vol'), min: 0.01, max: 0.9, step: 0.005, value: params.vol, text: percent(params.vol), set: (v) => (params.vol = round(v, 0.005)) },
  { key: 'corrStocks', label: t('parametricPage.diversifier.corrStocks'), min: -1, max: 1, step: 0.05, value: params.corrStocks, text: formatDecimal2(params.corrStocks), set: (v) => (params.corrStocks = round(v, 0.05)) },
  { key: 'corrBonds', label: t('parametricPage.diversifier.corrBonds'), min: -1, max: 1, step: 0.05, value: params.corrBonds, text: formatDecimal2(params.corrBonds), set: (v) => (params.corrBonds = round(v, 0.05)) },
])
const rateSliders = computed(() => [
  { key: 'riskFree', label: t('parametricPage.diversifier.riskFree'), min: 0, max: 0.08, step: 0.001, value: riskFree.value, text: percent(riskFree.value), set: (v) => (riskFree.value = round(v, 0.001)) },
  { key: 'spread', label: t('parametricPage.diversifier.spread'), min: 0, max: 0.03, step: 0.001, value: spread.value, text: percent(spread.value), disabled: !leverage.value, set: (v) => (spread.value = round(v, 0.001)) },
])

const origin = computed(() =>
  params.historical
    ? t('parametricPage.diversifier.fromHistory', { from: props.range[0], to: props.range[1] })
    : t(`parametricPage.diversifier.assumed.${selected.value}`),
)

const model = computed(() =>
  diversifierModel({ stats: props.stats, params, riskFree: riskFree.value, spread: spread.value, leverage: leverage.value }),
)

const names = computed(() => [t('parametricPage.diversifier.stocks'), t('parametricPage.diversifier.bonds'), t(`parametricPage.diversifier.assets.${selected.value}`)])

const leverageText = computed(() => {
  const m = model.value
  if (!leverage.value) return t('parametricPage.diversifier.leverageOff')
  if (!m.tangent) return t('parametricPage.diversifier.noTangent')
  const parts = []
  if (m.toStocksVol) parts.push(t('parametricPage.diversifier.toStocksVol', { leverage: formatDecimal2(m.toStocksVol.L), mean: percent(m.toStocksVol.mean), stocks: percent(m.stocks.mean) }))
  else parts.push(t('parametricPage.diversifier.noLeverageNeeded'))
  if (m.below.length) parts.push(t('parametricPage.diversifier.belowNote'))
  return parts.join(' ')
})

const tangentKpis = computed(() => {
  const tg = model.value.tangent
  return [
    { label: t('parametricPage.diversifier.sharpe'), value: formatDecimal2(tg.sharpe) },
    { label: t('parametricPage.stats.mean'), value: percent(tg.mean) },
    { label: t('parametricPage.stats.vol'), value: percent(tg.vol) },
    ...names.value.map((name, i) => ({ label: name, value: percent(tg.w[i]) })),
  ]
})

const option = computed(() =>
  diversifierOption(
    model.value,
    {
      mean: t('parametricPage.stats.mean'),
      vol: t('parametricPage.stats.vol'),
      sharpe: t('parametricPage.diversifier.sharpe'),
      sharpeHigh: t('parametricPage.diversifier.sharpeHigh'),
      sharpeLow: t('parametricPage.diversifier.sharpeLow'),
      cloud: t('parametricPage.diversifier.cloud'),
      frontier: t('parametricPage.frontier.curve'),
      tangent: t('parametricPage.diversifier.tangent'),
      line: t('parametricPage.diversifier.line'),
      below: t('parametricPage.diversifier.below'),
      levered: t('parametricPage.diversifier.levered'),
      equalReturn: t('parametricPage.diversifier.equalReturn'),
      assets: t('parametricPage.diversifier.alone'),
      leverage: t('parametricPage.diversifier.leverageShort'),
      names: names.value,
    },
    chartInk(theme.isDark.value ? 'dark' : 'light'),
  ),
)

const summary = computed(() =>
  model.value.tangent
    ? t('parametricPage.diversifier.summary', {
        asset: names.value[2],
        sharpe: formatDecimal2(model.value.tangent.sharpe),
        share: percent(model.value.tangent.w[2]),
      })
    : t('parametricPage.diversifier.noTangent'),
)
</script>
