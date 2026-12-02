// Graphique de la page Regimes : le rendement des actions américaines chaque année depuis 1928, en barres bleues pour
// les années classées en expansion et rouges pour celles classées en crise (probabilité de crise supérieure à 50 %).

import { baseOption, categoryAxis, legendTop, tooltipBox, tooltipHtml, valueAxis } from '../chartTheme.js'
import { axisPercent, percent } from '../format.js'
import { BLUE, NEGATIVE } from '../palette.js'

/** years : [{ year, r, crisis (probabilité) }] ; labels : { expansion, crisis, stocks, probability }. */
export function regimeYearsOption(years, labels) {
  const isCrisis = (point) => point.crisis > 0.5
  const bars = (crisis) => ({
    name: crisis ? labels.crisis : labels.expansion,
    type: 'bar',
    stack: 'regime',
    color: crisis ? NEGATIVE : BLUE,
    barCategoryGap: '20%',
    data: years.map((point) => (isCrisis(point) === crisis ? Math.round(point.r * 10000) / 100 : null)),
  })
  return {
    ...baseOption(),
    grid: { left: 4, right: 16, top: 40, bottom: 8, containLabel: true },
    legend: legendTop([labels.expansion, labels.crisis]),
    tooltip: tooltipBox({
      trigger: 'axis',
      axisPointer: { type: 'shadow' },
      formatter: (params) => {
        const point = years[[].concat(params)[0]?.dataIndex]
        if (!point) return ''
        return tooltipHtml(String(point.year), [
          { color: isCrisis(point) ? NEGATIVE : BLUE, label: labels.stocks, value: percent(point.r), strong: true },
          { label: labels.probability, value: percent(point.crisis), strong: false },
        ])
      },
    }),
    xAxis: categoryAxis(years.map((point) => String(point.year))),
    yAxis: valueAxis(axisPercent),
    series: [bars(false), bars(true)],
  }
}
