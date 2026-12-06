// Graphique « année / montant » en bas de « Ta cible » (page Models > Target) : ton patrimoine total chaque année,
// d'aujourd'hui à l'année visée, en barres empilées : ce que tu as aujourd'hui (gris), tes versements cumulés (bleu)
// et les intérêts composés cumulés (bleu nuit). Données : projectTotals() de lib/target.js.

import { baseOption, categoryAxis, legendTop, tooltipBox, tooltipHtml, valueAxis } from '../chartTheme.js'
import { axisAmountFormatter, formatAmount } from '../format.js'
import { BLUE, CONTEXT, NAVY, chartInk } from '../palette.js'
import { t } from '../../i18n/index.js'

/** `path` : [{ year, total, contributions, interest }] (projectTotals) ; `today` : patrimoine d'aujourd'hui. */
export function targetGrowthOption(path, today, ink = chartInk()) {
  const names = {
    today: t('targetPage.growth.today'),
    contributions: t('targetPage.growth.contributions'),
    interest: t('targetPage.growth.interest'),
  }
  const max = Math.max(...path.map((p) => p.total), 1)
  const bar = (name, color, values) => ({
    name,
    type: 'bar',
    stack: 'total',
    barMaxWidth: 36,
    itemStyle: { color },
    emphasis: { focus: 'series' },
    data: values,
  })
  return {
    ...baseOption(),
    grid: { left: 8, right: 16, top: 72, bottom: 8, containLabel: true }, // place pour la légende sur deux lignes (mobile)
    legend: legendTop([names.today, names.contributions, names.interest]),
    tooltip: tooltipBox({
      trigger: 'axis',
      axisPointer: { type: 'shadow' },
      formatter: (params) => {
        const p = path[params[0]?.dataIndex ?? 0]
        return tooltipHtml(String(p.year), [
          { label: t('targetPage.growth.total'), value: formatAmount(p.total), strong: true },
          { color: CONTEXT, label: names.today, value: formatAmount(today) },
          { color: BLUE, label: names.contributions, value: formatAmount(p.contributions) },
          { color: NAVY, label: names.interest, value: formatAmount(p.interest) },
        ])
      },
    }),
    xAxis: categoryAxis(path.map((p) => String(p.year))),
    yAxis: valueAxis(axisAmountFormatter(max)),
    series: [
      bar(names.today, CONTEXT, path.map(() => today)),
      bar(names.contributions, BLUE, path.map((p) => p.contributions)),
      // Intérêts négatifs (rendement < 0) : sous la barre, toujours empilés
      bar(names.interest, NAVY, path.map((p) => p.interest)),
    ],
    textStyle: { color: ink.ink2 },
  }
}
