<!--
  Vitrine des graphiques de la page de présentation : six vrais graphiques du site (mêmes spécifications, même code),
  construits avec les tables fictives de lib/sample.js. Chaque carte dit à quelle question le graphique répond et
  mène à sa page. Les montants fictifs (en euros) sont convertis dans la devise d'affichage ; Privacy les masque
  comme ailleurs.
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
          <h3 class="mt-4 text-lg font-semibold text-ink">{{ t(`home.gallery.${card.key}.title`) }}</h3>
          <p class="mt-1 text-sm text-ink-2">{{ t(`home.gallery.${card.key}.text`) }}</p>
          <div class="mt-4 flex-1">
            <BaseChart v-if="card.option" :option="card.option" :height="300" :label="card.label" />
          </div>
        </li>
      </ul>

      <p class="mt-10 max-w-2xl text-ink-2">{{ t('home.gallery.more') }}</p>
      <p class="mt-3 text-sm text-ink-3">{{ t('home.product.samples') }}</p>
    </div>
  </section>
</template>

<script setup>
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'
import BaseChart from '../charts/BaseChart.vue'
import budgetFlow from '../../lib/charts/budgetFlow.js'
import { envelopeTypes } from '../../lib/charts/envelopes.js'
import flowAllocation from '../../lib/charts/flowAllocation.js'
import flowVariation from '../../lib/charts/flowVariation.js'
import { wealthChart } from '../../lib/charts/returns.js'
import { fanOption } from '../../lib/charts/simulationFan.js'
import { convertLatest, displayCurrency } from '../../lib/displayCurrency.js'
import { computeReturns, readFlows, readWealth } from '../../lib/returns.js'
import { sampleAssetHistory, sampleBudget, sampleEnvelopes, sampleFan, sampleInout } from '../../lib/sample.js'
import { MENU_NAMES } from '../../i18n/menu.js'

const { t, locale } = useI18n()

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
  const history = inDisplayCurrency(sampleAssetHistory(), rate)
  const inout = inDisplayCurrency(sampleInout(), rate)
  const portfolio = inDisplayCurrency(sampleEnvelopes(), rate)
  const budget = inDisplayCurrency(sampleBudget(), rate)
  const fan = sampleFan()

  const returns = safely(() => {
    const result = computeReturns(readWealth(history).points, readFlows(inout))
    return result ? { option: wealthChart(result).option } : {}
  })

  return [
    { key: 'allocation', menu: MENU_NAMES.flow, to: '/charts/flow', model: safely(() => flowAllocation.build(history)) },
    { key: 'performance', menu: MENU_NAMES.performance, to: '/charts/performance', model: returns },
    { key: 'budget', menu: MENU_NAMES.budget, to: '/charts/budget', model: safely(() => budgetFlow.build(budget)) },
    { key: 'variation', menu: MENU_NAMES.flow, to: '/charts/flow', model: safely(() => flowVariation.build(history)) },
    { key: 'envelopes', menu: MENU_NAMES.envelopes, to: '/charts/envelopes', model: safely(() => envelopeTypes.build(portfolio)) },
    {
      key: 'simulation',
      menu: MENU_NAMES.simulation,
      to: '/simulation',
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
    label: card.model.summary || t('home.gallery.a11y', { title: t(`home.gallery.${card.key}.title`) }),
  }))
})
</script>
