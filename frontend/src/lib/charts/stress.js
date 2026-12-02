// Graphique de la page Stress testing : l'effet de chaque crise (et du choc sur mesure) sur ton portefeuille, en
// barres horizontales (rouge en baisse, bleu en hausse), avec deux repères par ligne : le 100 % actions (trait de la
// couleur du texte) et le 60/40 (trait gris).

import { axisLabelStyle, baseOption, categoryAxis, legendTop, tooltipBox, tooltipHtml, valueAxis } from '../chartTheme.js'
import { axisPercent, percent } from '../format.js'
import { BLUE, CONTEXT, NEGATIVE, chartInk } from '../palette.js'

/**
 * rows : [{ name, total, stocks, sixtyForty }] (fractions, de haut en bas) ;
 * names : { portfolio, stocks, sixtyForty } (légende).
 */
export function stressOption(rows, names) {
  const ink = chartInk().ink
  const points = (value) => Math.round(value * 10000) / 100 // fraction -> points de %, deux décimales
  const marker = (key, color) => ({
    name: names[key],
    type: 'scatter',
    color,
    symbol: 'rect',
    symbolSize: [3, 18],
    z: 4,
    data: rows.map((row) => points(row[key])),
  })

  return {
    ...baseOption(),
    grid: { left: 4, right: 24, top: 40, bottom: 8, containLabel: true },
    legend: legendTop([names.portfolio, names.stocks, names.sixtyForty]),
    tooltip: tooltipBox({
      trigger: 'axis',
      axisPointer: { type: 'shadow' },
      formatter: (params) => {
        const row = rows[[].concat(params)[0]?.dataIndex]
        if (!row) return ''
        return tooltipHtml(row.name, [
          { color: row.total < 0 ? NEGATIVE : BLUE, label: names.portfolio, value: percent(row.total), strong: true },
          { color: ink, label: names.stocks, value: percent(row.stocks) },
          { color: CONTEXT, label: names.sixtyForty, value: percent(row.sixtyForty) },
        ])
      },
    }),
    xAxis: valueAxis(axisPercent, { axisLabel: { ...axisLabelStyle, formatter: axisPercent, hideOverlap: true } }),
    yAxis: categoryAxis(
      rows.map((row) => row.name),
      { inverse: true, axisLabel: { ...axisLabelStyle, width: 110, overflow: 'break', lineHeight: 15 } },
    ),
    series: [
      {
        name: names.portfolio,
        type: 'bar',
        color: NEGATIVE,
        barMaxWidth: 22,
        data: rows.map((row) => ({
          value: points(row.total),
          itemStyle: { color: row.total < 0 ? NEGATIVE : BLUE, borderRadius: row.total < 0 ? [3, 0, 0, 3] : [0, 3, 3, 0] },
        })),
      },
      marker('stocks', ink),
      marker('sixtyForty', CONTEXT),
    ],
  }
}
