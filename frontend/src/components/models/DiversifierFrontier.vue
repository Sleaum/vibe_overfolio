<!--
  Frontière avec un actif diversifiant (page Models > Target, en bas de views/ModelsTargetPage.vue) : actions,
  obligations et un troisième actif choisi par onglet. Ses paramètres sont préremplis (historique de la période choisie,
  ou hypothèses de départ) et se règlent au curseur ; le levier emprunte au taux sans risque + spread. La frontière des
  actions et obligations seules sert de comparaison. En tête de la carte, le résultat (meilleur ratio de Sharpe avec et
  sans l'actif) ; le titre et l'explication du graphique sont juste au-dessus du graphique. Calculs : lib/diversifier.js ; graphique : lib/charts/diversifier.js.
  Période, onglet, levier et spread sont gardés par le navigateur (lib/preferences.js, « diversifier ») ; les curseurs
  de l'actif repartent des valeurs préremplies à chaque visite.
-->
<template>
  <section class="mt-8 rounded-xl border border-line bg-paper shadow-soft" aria-labelledby="titre-diversifiant">
    <header class="border-b border-line px-4 pt-4 sm:px-6">
      <div class="flex flex-wrap items-start justify-between gap-x-6 gap-y-3">
        <!-- Ce qu'apporte le diversifiant : meilleur Sharpe avec et sans lui -->
        <p class="min-w-0 max-w-3xl text-h3 text-ink" aria-live="polite">{{ gainText }}</p>
        <div>
          <p class="text-sm font-medium text-ink">{{ t('diversifierPage.period') }}</p>
          <SegmentedControl v-model="prefs.period" class="mt-1" :options="PERIODS" :label="t('diversifierPage.period')" />
        </div>
      </div>
      <!-- Onglets : l'actif diversifiant (flèches gauche / droite, Début, Fin) -->
      <div role="tablist" :aria-label="t('diversifierPage.tabs')" class="mt-4 flex flex-wrap gap-1" @keydown="onTabKey">
        <button
          v-for="item in DIVERSIFIERS"
          :id="`div-tab-${item.key}`"
          :key="item.key"
          :ref="(el) => (tabRefs[item.key] = el)"
          type="button"
          role="tab"
          :aria-selected="item.key === prefs.asset"
          :tabindex="item.key === prefs.asset ? 0 : -1"
          aria-controls="div-panel"
          class="-mb-px rounded-t-md border-b-2 px-3 py-2 text-sm font-medium transition-colors duration-150"
          :class="item.key === prefs.asset ? 'border-accent text-ink' : 'border-transparent text-ink-2 hover:text-ink'"
          @click="select(item.key)"
        >
          {{ t(`diversifierPage.assets.${item.key}`) }}
        </button>
      </div>
    </header>

    <div id="div-panel" role="tabpanel" :aria-labelledby="`div-tab-${prefs.asset}`" class="p-4 sm:p-6">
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
      <div class="mt-3 flex flex-wrap items-center gap-x-4 gap-y-2">
        <button type="button" class="text-sm font-semibold text-accent underline-offset-4 hover:underline" @click="reset">
          {{ t('diversifierPage.reset') }}
        </button>
        <p v-if="!model.consistent" class="text-sm font-medium text-danger" role="status">{{ t('diversifierPage.inconsistent') }}</p>
      </div>

      <div class="mt-6 grid gap-x-8 gap-y-5 border-t border-line pt-5 md:grid-cols-2">
        <div>
          <label class="flex items-center gap-2 text-sm font-medium text-ink">
            <input v-model="prefs.leverage" type="checkbox" class="h-4 w-4 accent-accent" />
            {{ t('diversifierPage.leverage') }}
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
            {{ t('diversifierPage.borrowRate', { rate: percent(riskFree + prefs.spread), riskFree: percent(riskFree), spread: percent(prefs.spread) }) }}
          </p>
        </div>
      </div>

      <div class="mt-6 flex flex-wrap items-start justify-between gap-x-6 gap-y-3 border-t border-line pt-5">
        <div class="min-w-0 max-w-3xl">
          <h2 id="titre-diversifiant" class="text-h3 text-ink">{{ t('diversifierPage.title') }}</h2>
          <p class="mt-1 text-ink-2">{{ t('diversifierPage.lead') }}</p>
        </div>
        <SegmentedControl v-model="view" :options="VIEWS" :label="t('chartUi.display')" />
      </div>
      <DataTableView
        v-if="view === 'table'"
        class="mt-4"
        :columns="table.columns"
        :rows="table.rows"
        :numeric="table.columns.map(() => true)"
        :caption="t('diversifierPage.tableCaption')"
      />
      <BaseChart v-else class="mt-2" :option="option" :height="500" :min-width="560" :label="summary" />

      <dl v-if="model.tangent" class="mt-6 grid gap-4 sm:grid-cols-3 lg:grid-cols-6">
        <div v-for="kpi in tangentKpis" :key="kpi.label" class="rounded-lg border border-line bg-wash p-4">
          <dt class="text-sm text-ink-2">{{ kpi.label }}</dt>
          <dd class="mt-1 text-xl font-bold tabular-nums text-ink">{{ kpi.value }}</dd>
        </div>
      </dl>
      <p v-else class="mt-6 text-ink-2">{{ t('diversifierPage.noTangent') }}</p>
      <p class="mt-4 text-sm text-ink-3">{{ t('diversifierPage.note') }}</p>
    </div>
  </section>
</template>

<script setup>
import { computed, nextTick, reactive, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import BaseChart from '../charts/BaseChart.vue'
import DataTableView from '../charts/DataTableView.vue'
import SegmentedControl from '../ui/SegmentedControl.vue'
import { PRESETS } from '../../lib/backtest.js'
import { DIVERSIFIERS, defaultRiskFree, diversifierDefaults, diversifierModel } from '../../lib/diversifier.js'
import { diversifierOption } from '../../lib/charts/diversifier.js'
import { formatDecimal2, percent } from '../../lib/format.js'
import { seriesStats } from '../../lib/parametric.js'
import { readPreference, writePreference } from '../../lib/preferences.js'
import { useTheme } from '../../composables/useTheme.js'
import { chartInk } from '../../lib/palette.js'

const { t } = useI18n()
const theme = useTheme()

const PERIODS = Object.keys(PRESETS).map((key) => ({ value: key, label: t(`parametricPage.periods.${key}`, { year: PRESETS[key][0] }) }))
const VIEWS = [
  { value: 'chart', label: t('chartUi.chart') },
  { value: 'table', label: t('chartUi.table') },
]

/** Choix gardés : période, onglet, levier, spread ; valeurs par défaut si rien d'enregistré ou illisible. */
function load() {
  const prefs = { period: 'all', asset: 'gold', leverage: true, spread: 0.003 }
  try {
    const saved = JSON.parse(readPreference('diversifier') ?? 'null')
    if (saved && typeof saved === 'object') {
      if (PRESETS[saved.period]) prefs.period = saved.period
      if (DIVERSIFIERS.some((d) => d.key === saved.asset)) prefs.asset = saved.asset
      if (typeof saved.leverage === 'boolean') prefs.leverage = saved.leverage
      if (Number.isFinite(saved.spread) && saved.spread >= 0 && saved.spread <= 0.03) prefs.spread = saved.spread
    }
  } catch {
    // stockage indisponible ou illisible : valeurs par défaut
  }
  return prefs
}
const prefs = reactive(load())
watch(prefs, (value) => writePreference('diversifier', JSON.stringify(value)), { deep: true })

const view = ref('chart')
const range = computed(() => PRESETS[prefs.period])
const stats = computed(() => seriesStats(range.value[0], range.value[1]))

const params = reactive({ mean: 0, vol: 0, corrStocks: 0, corrBonds: 0, historical: true })
const riskFree = ref(0)

function reset() {
  Object.assign(params, diversifierDefaults(prefs.asset, stats.value))
}
function select(key) {
  prefs.asset = key
  reset()
}
// Nouvelle période : paramètres historiques et taux sans risque recalculés
watch(
  stats,
  (value) => {
    reset()
    riskFree.value = defaultRiskFree(value)
  },
  { immediate: true },
)

// Onglets au clavier : flèches, Début et Fin déplacent la sélection et le focus
const tabRefs = {}
function onTabKey(event) {
  const keys = DIVERSIFIERS.map((d) => d.key)
  const i = keys.indexOf(prefs.asset)
  const next = { ArrowRight: i + 1, ArrowLeft: i - 1, Home: 0, End: keys.length - 1 }[event.key]
  if (next === undefined) return
  event.preventDefault()
  const key = keys[(next + keys.length) % keys.length]
  select(key)
  nextTick(() => tabRefs[key]?.focus())
}

const round = (x, step) => Math.round(x / step) * step
const assetSliders = computed(() => [
  { key: 'mean', label: t('diversifierPage.mean'), min: -0.02, max: 0.3, step: 0.001, value: params.mean, text: percent(params.mean), set: (v) => (params.mean = round(v, 0.001)) },
  { key: 'vol', label: t('diversifierPage.vol'), min: 0.01, max: 0.9, step: 0.005, value: params.vol, text: percent(params.vol), set: (v) => (params.vol = round(v, 0.005)) },
  { key: 'corrStocks', label: t('diversifierPage.corrStocks'), min: -1, max: 1, step: 0.05, value: params.corrStocks, text: formatDecimal2(params.corrStocks), set: (v) => (params.corrStocks = round(v, 0.05)) },
  { key: 'corrBonds', label: t('diversifierPage.corrBonds'), min: -1, max: 1, step: 0.05, value: params.corrBonds, text: formatDecimal2(params.corrBonds), set: (v) => (params.corrBonds = round(v, 0.05)) },
])
const rateSliders = computed(() => [
  { key: 'riskFree', label: t('diversifierPage.riskFree'), min: 0, max: 0.08, step: 0.001, value: riskFree.value, text: percent(riskFree.value), set: (v) => (riskFree.value = round(v, 0.001)) },
  { key: 'spread', label: t('diversifierPage.spread'), min: 0, max: 0.03, step: 0.001, value: prefs.spread, text: percent(prefs.spread), disabled: !prefs.leverage, set: (v) => (prefs.spread = round(v, 0.001)) },
])

const origin = computed(() =>
  params.historical
    ? t('diversifierPage.fromHistory', { from: range.value[0], to: range.value[1] })
    : t(`diversifierPage.assumed.${prefs.asset}`),
)

const model = computed(() =>
  diversifierModel({ stats: stats.value, params, riskFree: riskFree.value, spread: prefs.spread, leverage: prefs.leverage }),
)

const assetName = computed(() => t(`diversifierPage.assets.${prefs.asset}`))
const names = computed(() => [t('diversifierPage.stocks'), t('diversifierPage.bonds'), assetName.value])

const gainText = computed(() => {
  const m = model.value
  if (!m.tangent) return t('diversifierPage.noTangent')
  if (m.tangent.w[2] < 0.005) return t('diversifierPage.notIncluded', { asset: assetName.value })
  const values = {
    asset: assetName.value,
    without: m.without.tangent ? formatDecimal2(m.without.tangent.sharpe) : '–',
    with: formatDecimal2(m.tangent.sharpe),
    share: percent(m.tangent.w[2]),
  }
  // Gain invisible à deux décimales : le dire plutôt qu'afficher « de 0,47 à 0,47 »
  const tiny = m.without.tangent && m.tangent.sharpe - m.without.tangent.sharpe < 0.005
  return t(tiny ? 'diversifierPage.tinyGain' : 'diversifierPage.gain', values)
})

const leverageText = computed(() => {
  const m = model.value
  if (!prefs.leverage) return t('diversifierPage.leverageOff')
  if (!m.tangent) return t('diversifierPage.noTangent')
  const parts = []
  if (m.toStocksVol) parts.push(t('diversifierPage.toStocksVol', { leverage: formatDecimal2(m.toStocksVol.L), mean: percent(m.toStocksVol.mean), stocks: percent(m.stocks.mean) }))
  else parts.push(t('diversifierPage.noLeverageNeeded'))
  if (m.below.length) parts.push(t('diversifierPage.belowNote'))
  return parts.join(' ')
})

const tangentKpis = computed(() => {
  const tg = model.value.tangent
  return [
    { label: t('diversifierPage.sharpe'), value: formatDecimal2(tg.sharpe) },
    { label: t('parametricPage.stats.mean'), value: percent(tg.mean) },
    { label: t('parametricPage.stats.vol'), value: percent(tg.vol) },
    ...names.value.map((name, i) => ({ label: name, value: percent(tg.w[i]) })),
  ]
})

// Vue tableau : la frontière avec le diversifiant, du moins risqué au plus risqué
const table = computed(() => ({
  columns: [t('parametricPage.stats.vol'), t('parametricPage.stats.mean'), t('diversifierPage.sharpe'), ...names.value],
  rows: model.value.curve
    .filter((_, k, all) => k % 4 === 0 || k === all.length - 1)
    .map((p) => [percent(p.vol), percent(p.mean), formatDecimal2((p.mean - riskFree.value) / p.vol), ...p.w.map((x) => percent(x))]),
}))

const option = computed(() =>
  diversifierOption(
    model.value,
    {
      mean: t('parametricPage.stats.mean'),
      vol: t('parametricPage.stats.vol'),
      sharpe: t('diversifierPage.sharpe'),
      sharpeHigh: t('diversifierPage.sharpeHigh'),
      sharpeLow: t('diversifierPage.sharpeLow'),
      cloud: t('diversifierPage.cloud'),
      frontier: t('parametricPage.frontier.curve'),
      without: t('diversifierPage.without', { asset: assetName.value }),
      withoutTangent: t('diversifierPage.withoutTangent', { asset: assetName.value }),
      reference: t('diversifierPage.reference'),
      tangent: t('diversifierPage.tangent'),
      line: t('diversifierPage.line'),
      below: t('diversifierPage.below'),
      levered: t('diversifierPage.levered'),
      equalReturn: t('diversifierPage.equalReturn'),
      assets: t('diversifierPage.alone'),
      leverage: t('diversifierPage.leverageShort'),
      names: names.value,
    },
    chartInk(theme.isDark.value ? 'dark' : 'light'),
  ),
)

const summary = computed(() =>
  model.value.tangent
    ? t('diversifierPage.summary', {
        asset: assetName.value,
        sharpe: formatDecimal2(model.value.tangent.sharpe),
        share: percent(model.value.tangent.w[2]),
      })
    : t('diversifierPage.noTangent'),
)
</script>
