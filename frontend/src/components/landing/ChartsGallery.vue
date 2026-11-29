<!--
  Vitrine des graphiques de la page de présentation : huit vrais graphiques du site (mêmes spécifications, même code),
  construits avec le portefeuille fictif de lib/sample.js. Chaque carte porte le nom du graphique sur le site, le menu
  où le trouver, une phrase sur ce qu'il montre, et un lien vers sa page. Les montants fictifs (en euros) sont convertis
  dans la devise d'affichage ; Privacy les masque comme ailleurs. La carte du monde charge ses frontières à part.
-->
<template>
  <section aria-labelledby="titre-vitrine" class="section-y bg-wash">
    <div class="page-container">
      <h2 id="titre-vitrine" class="max-w-2xl text-h2 text-ink">{{ t('home.gallery.title') }}</h2>
      <p class="mt-4 max-w-2xl text-lead text-ink-2">{{ t('home.gallery.lead') }}</p>

      <ul class="mt-14 grid grid-cols-1 gap-6 lg:grid-cols-2">
        <li v-for="card in cards" :key="card.key" class="flex flex-col rounded-xl border border-line bg-paper p-5 shadow-soft">
          <div class="flex items-center justify-between gap-3">
            <span class="rounded-full border border-line bg-wash px-2.5 py-0.5 text-xs font-semibold text-ink-2">{{ card.menu }}</span>
            <router-link :to="card.to" class="text-sm font-semibold text-accent underline underline-offset-4 hover:text-accent-hover">
              {{ t('home.gallery.open') }}
            </router-link>
          </div>
          <h3 class="mt-4 text-lg font-semibold text-ink">{{ card.title }}</h3>
          <p class="mt-1 text-sm text-ink-2">{{ t(`home.gallery.${card.key}`) }}</p>
          <div class="mt-4 flex-1">
            <BaseChart v-if="card.option" :option="card.option" :height="card.height ?? 300" :label="card.label" />
            <!-- Légende de l'anneau (sur Snapshot, elle est à côté du graphique) -->
            <ul v-if="card.legend" class="mt-3 grid grid-cols-2 gap-x-6 gap-y-2 text-sm" aria-hidden="true">
              <li v-for="part in card.legend" :key="part.name" class="flex items-center gap-2">
                <span class="h-3 w-3 shrink-0 rounded-[3px]" :style="{ backgroundColor: part.color }"></span>
                <span class="flex-1 truncate text-ink">{{ part.name }}</span>
                <span class="tabular-nums text-ink-2">{{ part.share }}</span>
              </li>
            </ul>
          </div>
        </li>
      </ul>

      <p class="mt-10 max-w-2xl text-ink-2">{{ t('home.gallery.more') }}</p>
      <p class="mt-3 text-sm text-ink-3">{{ t('home.product.samples') }}</p>
    </div>
  </section>
</template>

<script setup>
import { computed, onMounted, ref } from 'vue'
import { useI18n } from 'vue-i18n'
import BaseChart from '../charts/BaseChart.vue'
import { donutOption } from '../../lib/charts/assetDonut.js'
import budgetFlow from '../../lib/charts/budgetFlow.js'
import { envelopeInstruments } from '../../lib/charts/envelopes.js'
import flowCurrency from '../../lib/charts/flowCurrency.js'
import { monthsChart } from '../../lib/charts/returns.js'
import { fanOption } from '../../lib/charts/simulationFan.js'
import { volatilityChart } from '../../lib/charts/volatility.js'
import { loadWorldMap, worldMapOption } from '../../lib/charts/worldMap.js'
import { convertLatest, displayCurrency } from '../../lib/displayCurrency.js'
import { percent } from '../../lib/format.js'
import { computeReturns, readFlows, readWealth } from '../../lib/returns.js'
import { sampleBudget, sampleFan, samplePositions } from '../../lib/sample.js'
import { buildSnapshot } from '../../lib/snapshot.js'
import { buildStrategy } from '../../lib/strategy.js'
import { MENU_NAMES } from '../../i18n/menu.js'

const { t, locale } = useI18n()

// Frontières des pays : chargées une fois la page affichée (~100 Ko), la carte apparaît ensuite
const mapReady = ref(false)
onMounted(() => {
  loadWorldMap()
    .then(() => {
      mapReady.value = true
    })
    .catch(() => {}) // pas de carte, les autres graphiques restent
})

const AMOUNT_COLUMNS = new Set(['Assets Master Currency', 'In', 'Out', 'Value'])

/** Table fictive (en euros) convertie dans la devise d'affichage, au dernier taux connu. */
function inDisplayCurrency(table, rate) {
  if (rate === 1) return table
  const rows = table.rows.map((row) =>
    Object.fromEntries(Object.entries(row).map(([key, value]) => [key, AMOUNT_COLUMNS.has(key) ? value * rate : value])),
  )
  return { ...table, rows }
}

/** Légende sur une seule ligne (défilante) : dans une carte, une légende sur deux lignes chevaucherait le graphique. */
function compact(option) {
  if (!option?.legend || Array.isArray(option.legend)) return option
  return { ...option, legend: { ...option.legend, type: 'scroll' } }
}

/** Un graphique qui ne se construit pas n'empêche pas les autres (la carte reste, sans graphique). */
function safely(build) {
  try {
    return build() ?? {}
  } catch {
    return {}
  }
}

const cards = computed(() => {
  void locale.value // titres et axes refaits au changement de langue
  const rate = convertLatest(1, 'EUR', displayCurrency.value) ?? 1
  const sample = samplePositions()
  const history = inDisplayCurrency(sample.history, rate)
  const portfolio = inDisplayCurrency(sample.portfolio, rate)
  const inout = inDisplayCurrency(sample.inout, rate)
  const fan = sampleFan()

  const snapshot = safely(() => {
    const model = buildSnapshot(portfolio, null, portfolio.rows[0]?.Date)
    if (!model.parts) return {}
    const legend = [...model.parts]
      .sort((a, b) => b.value - a.value)
      .map((part) => ({ name: part.label ?? part.name, color: part.color, share: percent(part.share) }))
    return { option: donutOption(model.parts, model.total, t('chart.totalAssets')), legend, cardHeight: 260 }
  })
  const months = safely(() => {
    const result = computeReturns(readWealth(history).points, readFlows(inout))
    return result ? { option: monthsChart(result).option } : {}
  })
  const map = safely(() => {
    const model = mapReady.value ? buildStrategy(portfolio).map : null
    if (!model) return {}
    // Carte entière dans la largeur de la carte : bords fixés des quatre côtés (le rapport largeur / hauteur est gardé)
    const option = worldMapOption(model)
    return { option: { ...option, geo: { ...option.geo, left: 8, right: 8, top: 8, bottom: 8 } } }
  })
  const volatility = volatilityChart(12)

  return [
    { key: 'currency', menu: MENU_NAMES.flow, to: '/charts/flow', title: flowCurrency.title, model: safely(() => flowCurrency.build(history)) },
    { key: 'snapshot', menu: MENU_NAMES.snapshot, to: '/charts/snapshot', title: t('snapshotPage.yourWealth'), model: snapshot },
    { key: 'months', menu: MENU_NAMES.performance, to: '/charts/performance', title: t('performancePage.monthsTitle'), model: months },
    {
      key: 'instruments',
      menu: MENU_NAMES.envelopes,
      to: '/charts/envelopes',
      title: envelopeInstruments.title,
      model: safely(() => envelopeInstruments.build(portfolio)),
    },
    { key: 'map', menu: MENU_NAMES.strategy, to: '/charts/strategy', title: t('strategyMap.title'), model: map },
    {
      key: 'volatility',
      menu: MENU_NAMES.volatility,
      to: '/charts/volatility',
      title: t('home.gallery.volatilityTitle'),
      model: { ...safely(() => volatility.build(history)), cardHeight: 400 },
    },
    {
      key: 'budget',
      menu: MENU_NAMES.budget,
      to: '/charts/budget',
      title: budgetFlow.title,
      model: { ...safely(() => budgetFlow.build(inDisplayCurrency(sampleBudget(), rate))), cardHeight: 520 }, // quatre niveaux, 26 postes
    },
    {
      key: 'monteCarlo',
      menu: MENU_NAMES.monteCarlo,
      to: '/simulation',
      title: t('simulationPage.fanTitle'),
      model: {
        option: fanOption(
          fan.points.map((point) => ({ ...point, values: point.values.map((value) => value * rate) })),
          { ...fan.goal, amount: fan.goal.amount * rate },
        ),
      },
    },
  ].map((card) => ({
    ...card,
    option: compact(card.model.option) ?? null,
    height: card.model.cardHeight ?? null, // hauteur propre à la vitrine ; sinon 300 px (pas celle de la page)
    legend: card.model.legend ?? null,
    label: card.model.summary || t('home.gallery.a11y', { title: card.title }),
  }))
})
</script>
