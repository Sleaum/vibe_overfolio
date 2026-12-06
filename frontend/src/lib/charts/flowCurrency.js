// Portfolio Flow 1 : patrimoine exprimé dans les devises choisies (EUR, USD, CHF, THB), un groupe de barres par mois.
// Table `history` : une colonne de montants par devise (par exemple « EUR » ou « Assets CHF »).
// Devises affichées : celles cochées au-dessus du graphique (lib/currencies.js, gardées sur le profil).
// Chaque devise a son axe (currencyScales) : le premier mois de la période, toutes les barres ont la même hauteur, et
// leur écart ensuite montre de combien ton patrimoine a varié dans chaque devise.

import { DataError, columnNames, requireColumns, rowsOf } from '../aggregate.js'
import { baseOption, categoryAxis, legendTop, tooltipBox, tooltipHtml, valueAxis, zoomSlider } from '../chartTheme.js'
import { axisAmountFormatter, formatMonthKey, formatMonthKeyTiny } from '../format.js'
import { blues } from '../palette.js'
import { availableCurrencies, selectedCurrencies } from '../currencies.js'
import { money, monthEnds, monthsSubtitle, signedPercent, skippedNote, totalsByDate, monthlyRows } from './flowData.js'
import { t, tList } from '../../i18n/index.js'


/**
 * Échelles des devises : chacune a son axe, qui part de 0, et le premier mois de la période a la même hauteur dans
 * toutes les devises. Le premier axe finit sur un nombre rond ; les autres ont le même rapport « haut de l'axe ÷
 * premier mois », donc leurs graduations tombent sur les mêmes lignes. Base d'une devise : son premier montant positif
 * (le premier mois, sauf s'il manque). Renvoie [{ base, max }] dans l'ordre des séries.
 */
export function currencyScales(series) {
  const bases = series.map((serie) => serie.values.find((value) => value > 0) ?? 0)
  const ratio = Math.max(1, ...series.map((serie, i) => (bases[i] > 0 ? Math.max(...serie.values) / bases[i] : 1)))
  const first = bases.findIndex((base) => base > 0)
  if (first < 0) return series.map(() => ({ base: 0, max: 1 }))
  const top = niceStep((bases[first] * ratio) / SPLITS) * SPLITS
  const shared = top / bases[first]
  return bases.map((base, i) => ({ base, max: base > 0 ? base * shared : Math.max(1, ...series[i].values) }))
}

/** Nombre de graduations de chaque axe (les mêmes partout, pour que les lignes coïncident). */
const SPLITS = 5

/** Pas « rond » au moins égal à `raw` : 1, 2, 2,5, 3, 4, 5, 6 ou 8 × 10^n (assez fin pour ne pas gâcher la hauteur). */
function niceStep(raw) {
  if (!(raw > 0)) return 1
  const power = 10 ** Math.floor(Math.log10(raw))
  const step = [1, 2, 2.5, 3, 4, 5, 6, 8, 10].find((m) => m * power >= raw - 1e-9) ?? 10
  return step * power
}

/** Largeur estimée des étiquettes d'un axe, en pixels (police de 12 px). */
const labelWidth = (labels) => Math.ceil(Math.max(...labels.map((label) => String(label).length)) * 7) + 10

export function currencyOption(months, series) {
  const zoom = months.length > 30
  const scales = currencyScales(series)
  // Un axe par devise : à gauche puis à droite, en alternance ; au-delà de deux, décalés vers l'extérieur
  const offsets = { left: 0, right: 0 }
  const yAxis = series.map((serie, i) => {
    const { max } = scales[i]
    const side = i % 2 === 0 ? 'left' : 'right'
    const width = labelWidth(
      Array.from({ length: SPLITS + 1 }, (_, k) => axisAmountFormatter(max, serie.code, { mask: false })((max * k) / SPLITS)),
    )
    const offset = offsets[side]
    offsets[side] += width
    return valueAxis(axisAmountFormatter(max, serie.code), {
      position: side,
      offset,
      min: 0,
      max,
      interval: max / SPLITS,
      // Trait de l'axe à la couleur de sa devise ; étiquettes à l'encre du thème (les bleus clairs se liraient mal)
      axisLine: { show: true, lineStyle: { color: serie.color, width: 3 } },
      splitLine: { show: i === 0, lineStyle: { width: 1, type: 'solid' } },
    })
  })
  return {
    ...baseOption(),
    grid: { left: offsets.left + 4, right: offsets.right + 4, top: 40, bottom: zoom ? 52 : 28 },
    legend: legendTop(series.map((serie) => serie.code)),
    tooltip: tooltipBox({
      trigger: 'axis',
      axisPointer: { type: 'shadow' },
      formatter: (params) => {
        const index = [].concat(params)[0]?.dataIndex
        const month = months[index]
        if (!month) return ''
        return tooltipHtml(
          formatMonthKey(month.key),
          series.map((serie, i) => {
            const base = scales[i].base
            const change = base > 0 && index > 0 ? ` (${signedPercent((serie.values[index] / base - 1) * 100)})` : ''
            return { color: serie.color, label: serie.code, value: money(serie.values[index], serie.code) + change }
          }),
        )
      },
    }),
    xAxis: categoryAxis(months.map((month) => formatMonthKeyTiny(month.key))),
    yAxis,
    dataZoom: zoom ? [zoomSlider()] : undefined,
    series: series.map((serie, i) => ({
      name: serie.code,
      type: 'bar',
      yAxisIndex: i,
      barMaxWidth: 14,
      barGap: '12%',
      barCategoryGap: '35%',
      itemStyle: { color: serie.color, borderRadius: [3, 3, 0, 0] },
      data: serie.values.map((value) => Math.round(value)),
    })),
  }
}

export default {
  slug: 'wealth-by-currency',
  amounts: true, // suit le bouton Brut / Net (lib/amounts.js)
  get title() {
    return t('charts.currency.title')
  },
  get summary() {
    return t('charts.currency.summary')
  },
  table: 'history',
  projection: true, // + le mois prochain, tiré de portfolio (wealth/projection.py)
  minWidth: 720,
  get explain() {
    return tList('charts.currency.explain')
  },
  get source() {
    return t('charts.currency.source')
  },

  build(table) {
    const cols = requireColumns(table, { date: ['Date'] })
    const { shown: available, more } = availableCurrencies(table)

    if (!available.length) {
      throw new DataError(
        t('charts.currency.noColumn', {
          table: table?.name ?? 'history',
          available: columnNames(table).join(', ') || t('data.none'),
        }),
      )
    }

    const rows = monthlyRows(rowsOf(table), cols.date)
    const months = monthEnds(rows, cols.date)
    if (!months.length) return { empty: t('errors.noDates', { table: 'history' }) }

    // Devises cochées, une nuance de bleu chacune (de la plus foncée à la plus claire)
    const codes = selectedCurrencies(available)
    const shades = blues(codes.length)
    const found = available.filter((item) => codes.includes(item.code))
    const series = found.map((currency, index) => {
      const totals = totalsByDate(rows, cols.date, currency.column)
      return { ...currency, color: shades[index], values: months.map((month) => totals.get(month.iso) ?? 0) }
    })
    const last = months.length - 1

    return {
      subtitle: monthsSubtitle(months),
      summary: t('charts.currency.a11y', {
        codes: series.map((serie) => serie.code).join(', '),
        from: formatMonthKey(months[0].key),
        to: formatMonthKey(months[last].key),
        amounts: series.map((serie) => money(serie.values[last], serie.code)).join(', '),
      }),
      option: currencyOption(months, series),
      // Choix des devises, affiché au-dessus du graphique (CurrencyPicker.vue)
      currencies: { available: available.map((item) => item.code), selected: codes, more },
      height: 360,
      table: {
        columns: [t('chart.month'), ...series.map((serie) => serie.code)],
        numeric: [false, ...series.map(() => true)],
        rows: [...months]
          .map((month, m) => [formatMonthKey(month.key), ...series.map((serie) => money(serie.values[m], serie.code))])
          .reverse(),
      },
      note: [
        t('charts.currency.columnsFound', { columns: found.map((currency) => currency.column).join(', ') }),
        skippedNote(months.skipped),
      ]
        .filter(Boolean)
        .join(' '),
    }
  },
}
