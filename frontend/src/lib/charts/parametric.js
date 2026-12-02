// Graphique de la page Parametric : la frontière efficiente (rendement attendu selon la volatilité), les séries
// historiques en points gris, ton portefeuille en bleu et les deux répartitions de la frontière qui lui correspondent
// (même risque, même rendement) en losanges.

import { axisLabelStyle, baseOption, legendTop, tooltipBox, tooltipHtml, valueAxis } from '../chartTheme.js'
import { axisPercent, percent } from '../format.js'
import { BLUE, CONTEXT, NAVY, chartInk } from '../palette.js'

const pct = (x) => Math.round(x * 10000) / 100 // fraction -> points de %

/**
 * curve : [{ mean, vol }] (frontière) ; series : [{ name, mean, vol }] ; mine : { name, mean, vol } ;
 * alternatives : [{ name, mean, vol }] ; labels : { frontier, series, mean, vol } (légende et infobulles).
 */
export function frontierOption(curve, series, mine, alternatives, labels) {
  const tip = (name, point) =>
    tooltipHtml(name, [
      { label: labels.mean, value: percent(point.mean), strong: true },
      { label: labels.vol, value: percent(point.vol), strong: false },
    ])
  const scatter = (name, points, style) => ({
    name,
    type: 'scatter',
    data: points.map((point) => ({
      value: [pct(point.vol), pct(point.mean)],
      name: point.name,
      // Étiquette à gauche quand un autre point est juste à droite (sinon elles se chevauchent)
      label: { position: points.some((o) => o !== point && o.vol > point.vol && o.vol - point.vol < 0.03 && Math.abs(o.mean - point.mean) < 0.015) ? 'left' : 'right' },
    })),
    tooltip: { formatter: (params) => tip(params.data.name, { mean: params.data.value[1] / 100, vol: params.data.value[0] / 100 }) },
    ...style,
  })
  return {
    ...baseOption(),
    grid: { left: 30, right: 40, top: 44, bottom: 28, containLabel: true },
    legend: legendTop([labels.frontier, labels.series, mine.name, ...(alternatives.length ? [labels.alternatives] : [])]),
    tooltip: tooltipBox({ trigger: 'item' }),
    xAxis: valueAxis(axisPercent, { name: labels.vol, nameLocation: 'middle', nameGap: 28, nameTextStyle: axisLabelStyle, min: 0 }),
    yAxis: valueAxis(axisPercent, { name: labels.mean, nameLocation: 'middle', nameRotate: 90, nameGap: 44, nameTextStyle: axisLabelStyle, min: 0 }),
    series: [
      {
        name: labels.frontier,
        type: 'line',
        data: curve.map((point) => [pct(point.vol), pct(point.mean)]),
        symbol: 'none',
        smooth: true,
        lineStyle: { width: 2.5, color: BLUE },
        itemStyle: { color: BLUE },
        tooltip: { show: false },
      },
      scatter(labels.series, series, {
        symbolSize: 9,
        itemStyle: { color: CONTEXT },
        label: { show: true, formatter: (params) => params.data.name, ...axisLabelStyle },
      }),
      scatter(mine.name, [mine], { symbolSize: 16, itemStyle: { color: BLUE, borderColor: chartInk().surface, borderWidth: 2 }, z: 6 }),
      ...(alternatives.length ? [scatter(labels.alternatives, alternatives, { symbol: 'diamond', symbolSize: 14, itemStyle: { color: NAVY }, z: 5 })] : []),
    ],
  }
}
