// Graphique de la page Backtesting : ton portefeuille et les deux comparaisons (100 % actions, 60/40), année par année.
// Deux mesures : la valeur de 100 investis au départ (échelle linéaire ou logarithmique), ou l'écart au plus haut
// atteint (baisse depuis le sommet, en %). Le portefeuille testé est en bleu épais ; les comparaisons, plus fines.

import { axisLabelStyle, baseOption, legendTop, tooltipBox, tooltipHtml, valueAxis } from '../chartTheme.js'
import { axisPercent, formatNumber, percent } from '../format.js'
import { BLUE, CONTEXT, NAVY } from '../palette.js'
import { t } from '../../i18n/index.js'

/** Couleur et trait de chaque course : ton portefeuille, 100 % actions, 60/40. */
export const RUN_STYLE = {
  portfolio: { color: BLUE, width: 3 },
  stocks: { color: NAVY, width: 1.5 },
  sixtyForty: { color: CONTEXT, width: 1.5, type: 'dashed' },
}

/**
 * runs : [{ key, name, points: [{ year, value, drawdown }] }] (mêmes années pour toutes) ;
 * metric : 'value' ou 'drawdown' ; log : échelle logarithmique pour la valeur ; startLabel : libellé du point de départ.
 */
export function backtestOption(runs, { metric = 'value', log = false, startLabel = '' } = {}) {
  const points = runs[0]?.points ?? []
  const labels = points.map((point, i) => (i === 0 ? startLabel : String(point.year)))
  const pick = (point) => (metric === 'value' ? point.value : point.drawdown * 100)
  const format = (point) => (metric === 'value' ? formatNumber(Math.round(point.value)) : percent(point.drawdown))

  return {
    ...baseOption(),
    grid: { left: 4, right: 24, top: 44, bottom: 8, containLabel: true },
    legend: legendTop(runs.map((run) => run.name), { line: true }),
    tooltip: tooltipBox({
      trigger: 'axis',
      axisPointer: { type: 'line', lineStyle: { width: 1 } },
      formatter: (params) => {
        const index = [].concat(params)[0]?.dataIndex
        if (index === undefined || !points[index]) return ''
        const title = index === 0 ? startLabel : t('backtestPage.chart.endOf', { year: points[index].year })
        return tooltipHtml(
          title,
          runs.map((run) => ({
            color: RUN_STYLE[run.key]?.color,
            label: run.name,
            value: format(run.points[index]),
            strong: run.key === 'portfolio',
          })),
        )
      },
    }),
    xAxis: {
      type: 'category',
      data: labels,
      boundaryGap: false,
      axisTick: { show: false },
      axisLabel: { ...axisLabelStyle, hideOverlap: true },
    },
    yAxis:
      metric === 'value'
        ? valueAxis((value) => formatNumber(value), log ? { type: 'log', logBase: 10, min: (range) => Math.min(100, range.min) } : { scale: true })
        : valueAxis((value) => axisPercent(value), { max: 0 }),
    series: runs.map((run) => {
      const style = RUN_STYLE[run.key] ?? { color: CONTEXT, width: 1.5 }
      return {
        name: run.name,
        type: 'line',
        data: run.points.map((point) => Math.round(pick(point) * 100) / 100),
        symbol: 'circle',
        symbolSize: 5,
        showSymbol: false,
        lineStyle: { width: style.width, color: style.color, type: style.type ?? 'solid' },
        itemStyle: { color: style.color },
        ...(metric === 'drawdown' && run.key === 'portfolio' ? { areaStyle: { color: style.color, opacity: 0.12 } } : {}),
        z: run.key === 'portfolio' ? 5 : 3,
      }
    }),
  }
}
