<!--
  Page « Performance » (/charts/performance) : ce que tes placements ont vraiment rapporté, versements mis à part.
  Tables : history (patrimoine net à chaque relevé, positions actuelles comprises) et inout (versements, facultative).
  Réglages sous le titre, comme sur Flow : année (?annee=2026) et mois de début et de fin (?de=2026-03&a=2026-09).
  Haut : Investi, Gain, Rendement annuel (IRR), Performance (TWR), puis du patrimoine de départ à celui d'arrivée
  (départ, versements, retraits, gain, arrivée).
  Milieu : risque et régularité (perte maximale, volatilité, ratio de Sharpe avec le taux sans risque choisi,
  meilleur et pire mois, mois en hausse). Bas : cinq graphiques (components/charts/ChartPanel.vue).
  Calculs : lib/returns.js ; graphiques : lib/charts/returns.js. Toujours en net, quel que soit le bouton Brut / Net.
-->
<template>
  <div>
    <header class="max-w-3xl">
      <h1 class="text-h2 text-ink">{{ t('pages.performance') }}{{ year ? ` ${year}` : '' }}</h1>
      <p class="mt-3 text-lead text-ink-2">{{ t('performancePage.lead', { currency: currencyLabel() }) }}</p>
    </header>

    <!-- Période : année, puis mois de début et de fin -->
    <section
      v-if="status === 'ready' && (years.length > 1 || months.length > 1)"
      class="mt-8 rounded-xl border border-line bg-paper p-4 shadow-soft sm:p-6"
      :aria-label="t('performancePage.settings')"
      data-testid="performance-settings"
    >
      <div class="flex flex-wrap items-end justify-between gap-x-6 gap-y-3">
        <div v-if="years.length > 1">
          <label for="annee-performance" class="block text-sm font-medium text-ink-2">{{ t('flowPage.period') }}</label>
          <select
            id="annee-performance"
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
      <MonthRangeSlider v-if="months.length > 1" class="mt-4" :months="months" :from="range.from" :to="range.to" @change="setMonths" />
    </section>

    <PageState
      :status="status"
      :error="error"
      :missing-table="missingTable"
      :problem="model?.problem"
      :empty="model?.empty"
      :reload="reload"
      table="history"
      kind="page"
      :loading-text="t('performancePage.loading')"
    >
      <p v-if="flowsWarning" role="note" class="mt-8 max-w-3xl rounded-lg border border-line bg-wash p-4 text-ink" data-testid="performance-no-inout">
        {{ flowsWarning }}
      </p>

      <div v-if="!result" class="mt-10 rounded-xl border border-line bg-wash p-6 text-ink-2">{{ t('performancePage.periodTooShort') }}</div>

      <template v-else>
        <!-- Ta performance -->
        <section aria-labelledby="titre-performance" class="mt-10 rounded-xl border border-line bg-paper shadow-soft">
          <div class="border-b border-line px-4 py-4 sm:px-6">
            <h2 id="titre-performance" class="text-h3 text-ink">{{ t('performancePage.yourPerformance') }}</h2>
            <p class="mt-1 text-sm text-ink-2" aria-live="polite">{{ periodLine }}</p>
          </div>
          <div class="space-y-6 p-4 sm:p-6">
            <dl class="grid grid-cols-1 gap-4 sm:grid-cols-2" data-testid="performance-kpis">
              <div v-for="kpi in mainKpis" :key="kpi.key" class="rounded-lg border border-line bg-wash p-4">
                <dt class="text-sm text-ink-2">{{ kpi.label }}</dt>
                <dd class="mt-1 text-2xl font-bold tabular-nums" :class="kpi.tone">{{ kpi.value }}</dd>
                <dd class="mt-1 text-sm text-ink-3">{{ kpi.hint }}</dd>
              </div>
            </dl>
            <div>
              <h3 class="text-sm font-semibold text-ink">{{ t('performancePage.breakdown') }}</h3>
              <dl class="mt-2 divide-y divide-line" data-testid="performance-breakdown">
                <div v-for="line in breakdown" :key="line.key" class="flex items-baseline justify-between gap-4 py-2" :class="line.strong ? 'font-semibold text-ink' : 'text-ink-2'">
                  <dt>{{ line.label }}</dt>
                  <dd class="whitespace-nowrap tabular-nums text-ink">{{ line.value }}</dd>
                </div>
              </dl>
            </div>
          </div>
        </section>

        <!-- Risque et régularité -->
        <section aria-labelledby="titre-risque" class="mt-10 rounded-xl border border-line bg-paper shadow-soft">
          <div class="flex flex-wrap items-end justify-between gap-x-6 gap-y-3 border-b border-line px-4 py-4 sm:px-6">
            <div>
              <h2 id="titre-risque" class="text-h3 text-ink">{{ t('performancePage.risk') }}</h2>
              <p class="mt-1 text-sm text-ink-2">{{ t('performancePage.riskLead') }}</p>
            </div>
            <div>
              <label for="taux-sans-risque" class="block text-sm font-medium text-ink-2">{{ t('performancePage.riskFree') }}</label>
              <input
                id="taux-sans-risque"
                type="number"
                inputmode="decimal"
                min="-5"
                max="20"
                step="0.1"
                :value="riskFreePct"
                aria-describedby="taux-sans-risque-aide"
                class="mt-1 w-28 rounded-lg border border-line-strong bg-paper px-3 py-2 tabular-nums text-ink focus:outline-none focus-visible:ring-2 focus-visible:ring-accent"
                data-testid="risk-free"
                @change="setRiskFree($event.target.value)"
              />
              <p id="taux-sans-risque-aide" class="mt-1 max-w-xs text-xs text-ink-3">{{ t('performancePage.riskFreeHint') }}</p>
            </div>
          </div>
          <dl class="grid grid-cols-1 gap-4 p-4 sm:grid-cols-2 sm:p-6 lg:grid-cols-3" data-testid="performance-risk">
            <div v-for="kpi in riskKpis" :key="kpi.key" class="rounded-lg border border-line bg-wash p-4">
              <dt class="text-sm text-ink-2">{{ kpi.label }}</dt>
              <dd class="mt-1 text-xl font-bold tabular-nums" :class="kpi.tone">{{ kpi.value }}</dd>
              <dd class="mt-1 text-sm text-ink-3">{{ kpi.hint }}</dd>
            </div>
          </dl>
        </section>

        <!-- Graphiques -->
        <div class="mt-10 space-y-8">
          <ChartPanel
            v-for="panel in panels"
            :id="panel.id"
            :key="panel.id"
            :title="panel.title"
            :subtitle="panel.subtitle"
            :summary="panel.summary"
            :chart="panel.chart"
            :height="panel.height"
            :min-width="panel.minWidth"
            :testid="`performance-${panel.id}`"
          />
        </div>

        <p v-if="notes" class="mt-6 max-w-3xl text-sm text-ink-2">{{ notes }}</p>
      </template>

      <section aria-labelledby="titre-lecture" class="mt-12 max-w-3xl border-t border-line pt-6 text-ink-2">
        <h2 id="titre-lecture" class="text-h3 text-ink">{{ t('performancePage.howTitle') }}</h2>
        <ul class="mt-3 list-disc space-y-2 pl-5">
          <li v-for="(line, index) in tList('performancePage.how')" :key="index">{{ line }}</li>
        </ul>
        <i18n-t keypath="performancePage.footer" tag="p" scope="global" class="mt-4">
          <template #sheet>
            <router-link to="/googlesheet" class="font-semibold text-accent underline underline-offset-4 hover:text-accent-hover">GoogleSheet</router-link>
          </template>
        </i18n-t>
      </section>
    </PageState>
  </div>
</template>

<script setup>
import { computed, ref } from 'vue'
import { useI18n } from 'vue-i18n'
import { useRoute, useRouter } from 'vue-router'
import PageState from '../components/PageState.vue'
import ChartPanel from '../components/charts/ChartPanel.vue'
import AppButton from '../components/ui/AppButton.vue'
import MonthRangeSlider from '../components/ui/MonthRangeSlider.vue'
import { usePageModel } from '../composables/usePageModel.js'
import { DataError } from '../lib/aggregate.js'
import { currencyLabel, formatAmount, formatDateLong, formatDecimal, formatMonthKey, percent } from '../lib/format.js'
import { readPreference, writePreference } from '../lib/preferences.js'
import { MIN_RETURNS, computeReturns, monthKeys, periodPoints, readFlows, readWealth } from '../lib/returns.js'
import { drawdownChart, growthChart, monthsChart, wealthChart, yearsChart } from '../lib/charts/returns.js'
import { signedPercent2 } from '../lib/snapshot.js'
import { tList } from '../i18n/index.js'

const { t } = useI18n()
const route = useRoute()
const router = useRouter()

// history avec les positions actuelles (mois prochain du serveur) ; inout facultative mais attendue : sans elle, les
// versements ne peuvent pas être mis à part (la page le dit)
const { status, model, error, missingTable, reload } = usePageModel({
  required: [{ name: 'history', projection: true }],
  optional: ['inout'],
  waitOptional: true,
  build: ({ history, inout }) => {
    const wealth = readWealth(history)
    if (wealth.points.length < 2) return { empty: t('performancePage.notEnough') }
    let flows = []
    let flowsProblem = ''
    try {
      flows = readFlows(inout)
    } catch (err) {
      if (!(err instanceof DataError)) throw err
      flowsProblem = err.message
    }
    return { ...wealth, flows, hasInout: Boolean(inout), flowsProblem }
  },
})

/* ---------- Période (?annee=, ?de=, ?a=) ---------- */

const points = computed(() => (status.value === 'ready' ? model.value.points : []))
const years = computed(() => [...new Set(points.value.map((p) => p.key.slice(0, 4)))].sort().reverse())
const year = computed(() => {
  const asked = String(route.query.annee ?? '')
  return years.value.includes(asked) ? asked : ''
})
const months = computed(() => monthKeys(points.value).filter((key) => !year.value || key.startsWith(`${year.value}-`)))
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
const setYear = (value) => router.replace({ query: { ...route.query, annee: value || undefined, de: undefined, a: undefined } })
function setMonths(chosen) {
  const list = months.value
  const full = !chosen || (chosen.from === list[0] && chosen.to === list[list.length - 1])
  router.replace({ query: { ...route.query, de: full ? undefined : chosen.from, a: full ? undefined : chosen.to } })
}

/* ---------- Taux sans risque (préférence du navigateur) ---------- */

const parseRate = (value) => {
  const n = Number(String(value ?? '').replace(',', '.'))
  return Number.isFinite(n) && n >= -5 && n <= 20 ? n : null
}
const riskFreePct = ref(parseRate(readPreference('riskFree')) ?? 0)
function setRiskFree(value) {
  const n = parseRate(value)
  riskFreePct.value = n ?? 0
  writePreference('riskFree', n ? String(n) : null)
}

/* ---------- Calculs ---------- */

const result = computed(() => {
  if (status.value !== 'ready') return null
  const chosen = periodPoints(points.value, range.value.from, range.value.to)
  return computeReturns(chosen, model.value.flows, { riskFree: riskFreePct.value / 100 })
})

const pct = (fraction) => (fraction === null || fraction === undefined ? '–' : signedPercent2(fraction))
const toneOf = (value) => (value === null || value === undefined ? 'text-ink' : value < 0 ? 'text-danger' : 'text-ink')

const periodLine = computed(() =>
  result.value ? t('performancePage.range', { from: formatDateLong(result.value.start.iso), to: formatDateLong(result.value.end.iso) }) : '',
)

const mainKpis = computed(() => {
  const r = result.value
  if (!r) return []
  return [
    {
      key: 'invested',
      label: t('performancePage.invested'),
      value: formatAmount(r.invested),
      hint: t('performancePage.investedHint', { start: formatAmount(r.start.value), flows: formatAmount(r.netFlows) }),
      tone: 'text-ink',
    },
    {
      key: 'gain',
      label: t('performancePage.gain'),
      value: formatAmount(r.gain),
      hint: r.gainPct === null ? '' : t('performancePage.gainHint', { pct: pct(r.gainPct) }),
      tone: toneOf(r.gain),
    },
    {
      key: 'irr',
      label: t('performancePage.irr'),
      value: pct(r.irr),
      hint: t('performancePage.irrHint'),
      tone: toneOf(r.irr),
    },
    {
      key: 'twr',
      label: t('performancePage.twr'),
      value: pct(r.twr),
      hint: r.twrAnnual === null ? t('performancePage.twrHintShort') : t('performancePage.twrHintAnnual', { pct: pct(r.twrAnnual) }),
      tone: toneOf(r.twr),
    },
  ]
})

const breakdown = computed(() => {
  const r = result.value
  if (!r) return []
  return [
    { key: 'start', label: t('performancePage.valueAt', { date: formatDateLong(r.start.iso) }), value: formatAmount(r.start.value), strong: true },
    { key: 'in', label: t('performancePage.deposits'), value: `+ ${formatAmount(r.inflows)}` },
    { key: 'out', label: t('performancePage.withdrawals'), value: `− ${formatAmount(r.outflows)}` },
    { key: 'gain', label: t('performancePage.gainLine'), value: `${r.gain < 0 ? '−' : '+'} ${formatAmount(Math.abs(r.gain))}` },
    { key: 'end', label: t('performancePage.valueAt', { date: formatDateLong(r.end.iso) }), value: formatAmount(r.end.value), strong: true },
  ]
})

// Une sous-période de plus de 45 jours n'est pas « un mois » : ses dates sont écrites en entier
const stepLabel = (step) => {
  const days = (Date.parse(step.to) - Date.parse(step.from)) / 86_400_000
  return days > 45 ? t('performancePage.range', { from: formatDateLong(step.from), to: formatDateLong(step.to) }) : formatMonthKey(step.key)
}

const riskKpis = computed(() => {
  const r = result.value
  if (!r) return []
  const needMore = t('performancePage.needMore', { count: MIN_RETURNS })
  const dd = r.maxDrawdown
  return [
    {
      key: 'drawdown',
      label: t('performancePage.maxDrawdown'),
      value: dd.depth < 0 ? pct(dd.depth) : percent(0),
      hint:
        dd.depth < 0
          ? [
              t('performancePage.range', { from: formatDateLong(dd.peakIso), to: formatDateLong(dd.troughIso) }),
              dd.recoveredIso ? t('performancePage.recovered', { date: formatDateLong(dd.recoveredIso) }) : t('performancePage.notRecovered'),
            ].join(' · ')
          : t('performancePage.noDrawdown'),
      tone: dd.depth < 0 ? 'text-danger' : 'text-ink',
    },
    {
      key: 'volatility',
      label: t('performancePage.volatility'),
      value: r.volatility === null ? '–' : percent(r.volatility),
      hint: r.volatility === null ? needMore : t('performancePage.volatilityHint', { count: r.returnsCount }, r.returnsCount),
      tone: 'text-ink',
    },
    {
      key: 'sharpe',
      label: t('performancePage.sharpe'),
      value: r.sharpe === null ? '–' : formatDecimal(r.sharpe),
      hint: r.sharpe === null ? needMore : t('performancePage.sharpeHint', { rate: percent(r.riskFree) }),
      tone: toneOf(r.sharpe),
    },
    {
      key: 'best',
      label: t('performancePage.bestMonth'),
      value: r.best ? pct(r.best.rate) : '–',
      hint: r.best ? stepLabel(r.best) : '',
      tone: toneOf(r.best?.rate),
    },
    {
      key: 'worst',
      label: t('performancePage.worstMonth'),
      value: r.worst ? pct(r.worst.rate) : '–',
      hint: r.worst ? stepLabel(r.worst) : '',
      tone: toneOf(r.worst?.rate),
    },
    {
      key: 'positive',
      label: t('performancePage.positiveMonths'),
      value: r.positiveShare === null ? '–' : percent(r.positiveShare),
      hint: t('performancePage.positiveHint', {
        up: r.steps.filter((step) => step.rate > 0).length,
        total: r.returnsCount,
      }),
      tone: 'text-ink',
    },
  ]
})

const panels = computed(() => {
  const r = result.value
  if (!r) return []
  const years = r.years.filter((year) => year.rate !== null)
  const months = r.steps.filter((step) => step.rate !== null)
  return [
    {
      id: 'wealth',
      title: t('performancePage.wealthTitle'),
      subtitle: t('performancePage.wealthSub'),
      summary: t('performancePage.wealthA11y', {
        start: formatAmount(r.start.value),
        end: formatAmount(r.end.value),
        invested: formatAmount(r.invested),
        gain: formatAmount(r.gain),
      }),
      chart: wealthChart(r),
      height: 360,
      minWidth: 560,
    },
    {
      id: 'growth',
      title: t('performancePage.growthTitle'),
      subtitle: t('performancePage.growthSub'),
      summary: t('performancePage.growthA11y', { twr: pct(r.twr) }),
      chart: growthChart(r),
      height: 300,
      minWidth: 560,
    },
    {
      id: 'drawdown',
      title: t('performancePage.drawdownTitle'),
      subtitle: t('performancePage.drawdownSub'),
      summary: t('performancePage.drawdownA11y', { depth: pct(r.maxDrawdown.depth) }),
      chart: drawdownChart(r),
      height: 240,
      minWidth: 560,
    },
    ...(years.length
      ? [
          {
            id: 'years',
            title: t('performancePage.yearsTitle'),
            subtitle: t('performancePage.yearsSub'),
            summary: t('performancePage.yearsA11y', { list: years.map((year) => `${year.year} ${pct(year.rate)}`).join(', ') }),
            chart: yearsChart(r),
            height: 300,
            minWidth: 0,
          },
        ]
      : []),
    ...(months.length
      ? [
          {
            id: 'months',
            title: t('performancePage.monthsTitle'),
            subtitle: t('performancePage.monthsSub'),
            summary: t('performancePage.monthsA11y', {
              count: months.length,
              best: r.best ? `${stepLabel(r.best)} ${pct(r.best.rate)}` : '–',
              worst: r.worst ? `${stepLabel(r.worst)} ${pct(r.worst.rate)}` : '–',
            }),
            chart: monthsChart(r),
            height: 160,
            minWidth: 640,
          },
        ]
      : []),
  ]
})

const flowsWarning = computed(() => {
  if (status.value !== 'ready') return ''
  if (model.value.flowsProblem) return t('performancePage.inoutProblem', { message: model.value.flowsProblem })
  return model.value.hasInout ? '' : t('performancePage.noInout')
})

const notes = computed(() => {
  const r = result.value
  if (!r) return ''
  const first = points.value[0]?.iso
  const before = first ? model.value.flows.filter((flow) => flow.iso <= first).length : 0
  return [
    model.value.current && r.end.iso === model.value.positionsDate
      ? t('performancePage.currentNote', { date: formatDateLong(model.value.positionsDate) })
      : '',
    r.skipped ? t('performancePage.skippedNote', { count: r.skipped }, r.skipped) : '',
    before && r.start.iso === first ? t('performancePage.flowsBeforeNote', { count: before }, before) : '',
  ]
    .filter(Boolean)
    .join(' ')
})
</script>
