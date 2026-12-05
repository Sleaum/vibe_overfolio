// Graphique « Frontière avec un actif diversifiant » (page Models > Target, components/models/DiversifierFrontier.vue) :
// mélanges de ton portefeuille et de l'actif ajouté (pas de 2 %) colorés par ratio de Sharpe, frontière (partie
// efficace des mélanges), portefeuille tangent, droite de levier (en rouge là où elle passe sous la frontière),
// repères à même volatilité et à même rendement que ton portefeuille, et les deux seuls en points gris.

import { axisLabelStyle, baseOption, legendTop, tooltipBox, tooltipHtml, valueAxis } from '../chartTheme.js'
import { axisPercent, formatDecimal2, percent } from '../format.js'
import { BLUE, BLUES, CONTEXT, NEGATIVE, NEGATIVE_2, chartInk } from '../palette.js'

const pct = (x) => Math.round(x * 10000) / 100 // fraction -> points de %

/**
 * model : diversifierModel() (lib/diversifier.js) ; labels : textes traduits
 * { mean, vol, sharpe, sharpeHigh, sharpeLow, cloud, frontier, tangent, line, below, sameVol, sameReturn, alone,
 *   leverage, names: [portefeuille, actif ajouté] }.
 */
export function diversifierOption(model, labels, ink = chartInk()) {
  const weightsRows = (w) => w.map((x, i) => ({ label: labels.names[i], value: percent(x) }))
  const pointTip = (title, p, extra = []) =>
    tooltipHtml(title, [
      { label: labels.mean, value: percent(p.mean), strong: true },
      { label: labels.vol, value: percent(p.vol) },
      ...extra,
    ])
  const at = (p) => [pct(p.vol), pct(p.mean)]

  const sharpes = model.cloud.map((p) => p.sharpe)
  const low = Math.min(...sharpes)
  const high = Math.max(...sharpes, model.tangent?.sharpe ?? -Infinity)

  /** @type {any[]} séries de types variés (nuage, courbes, repères) */
  const series = [
    {
      name: labels.cloud,
      type: 'scatter',
      symbolSize: 8,
      z: 2,
      data: model.cloud.map((p) => ({ value: [...at(p), p.sharpe], p })),
      tooltip: {
        formatter: (params) =>
          pointTip(labels.cloud, params.data.p, [{ label: labels.sharpe, value: formatDecimal2(params.data.p.sharpe) }, ...weightsRows(params.data.p.w)]),
      },
    },
    {
      name: labels.frontier,
      type: 'line',
      z: 3,
      symbol: 'none',
      lineStyle: { width: 2.5, color: ink.ink },
      itemStyle: { color: ink.ink },
      data: model.curve.map(at),
      tooltip: { show: false },
    },
    {
      name: labels.alone,
      type: 'scatter',
      z: 5,
      symbolSize: 11,
      itemStyle: { color: CONTEXT, borderColor: ink.surface, borderWidth: 1 },
      label: { show: true, position: 'right', formatter: (params) => params.data.name, ...axisLabelStyle },
      // Nom du portefeuille sous son point : à côté se pressent le portefeuille tangent et les repères du levier
      data: [model.base, model.added].map((p, i) => ({ name: labels.names[i], value: at(p), p, label: { position: i === 0 ? 'bottom' : 'right', distance: 10 } })),
      tooltip: {
        formatter: (params) => pointTip(params.data.name, params.data.p, [{ label: labels.sharpe, value: formatDecimal2(params.data.p.sharpe) }]),
      },
    },
  ]

  if (model.line.length) {
    series.push(
      {
        name: labels.line,
        type: 'line',
        z: 3,
        symbol: 'none',
        lineStyle: { width: 1.5, type: 'dashed', color: BLUE },
        itemStyle: { color: BLUE },
        data: model.line.map(at),
        tooltip: { show: false },
      },
      // Morceaux de la droite sous la frontière : emprunter y rapporte moins qu'un mélange sans levier
      ...model.below.map((run, k) => ({
        name: labels.below,
        id: `below-${k}`,
        type: 'line',
        z: 4,
        symbol: 'none',
        lineStyle: { width: 3, color: NEGATIVE },
        itemStyle: { color: NEGATIVE },
        data: run.map(at),
        tooltip: { show: false },
      })),
    )
    const marks = [
      model.sameVol && { name: labels.sameVol, symbol: 'diamond', p: model.sameVol },
      model.sameReturn && { name: labels.sameReturn, symbol: 'triangle', p: model.sameReturn },
    ].filter(Boolean)
    for (const mark of marks) {
      series.push({
        name: mark.name,
        type: 'scatter',
        z: 6,
        symbol: mark.symbol,
        symbolSize: 15,
        itemStyle: { color: BLUE, borderColor: ink.surface, borderWidth: 1.5 },
        data: [{ value: at(mark.p), p: mark.p }],
        tooltip: {
          formatter: (params) => pointTip(mark.name, params.data.p, [{ label: labels.leverage, value: `${formatDecimal2(params.data.p.L)}×` }]),
        },
      })
    }
  }

  if (model.tangent) {
    series.push({
      name: labels.tangent,
      type: 'scatter',
      z: 7,
      symbol: 'pin',
      symbolSize: 26,
      itemStyle: { color: NEGATIVE_2, borderColor: ink.surface, borderWidth: 1 },
      data: [{ value: at(model.tangent), p: model.tangent }],
      tooltip: {
        formatter: (params) =>
          pointTip(`${labels.tangent} · ${labels.sharpe} ${formatDecimal2(params.data.p.sharpe)}`, params.data.p, weightsRows(params.data.p.w)),
      },
    })
  }

  const names = series.map((s) => s.name).filter((name, i, all) => all.indexOf(name) === i)
  return {
    ...baseOption(),
    grid: { left: 30, right: 90, top: 64, bottom: 28, containLabel: true },
    legend: legendTop(names),
    tooltip: tooltipBox({ trigger: 'item' }),
    // Couleur des mélanges : ratio de Sharpe, du bleu pâle (faible) au bleu nuit (élevé)
    visualMap: {
      type: 'continuous',
      seriesIndex: 0,
      dimension: 2,
      min: Number.isFinite(low) ? low : 0,
      max: Number.isFinite(high) && high > low ? high : low + 0.01,
      inRange: { color: [BLUES[7], BLUES[4], BLUES[0]] },
      orient: 'vertical',
      right: 0,
      top: 'middle',
      itemHeight: 220,
      calculable: false,
      text: [labels.sharpeHigh, labels.sharpeLow],
      textStyle: { ...axisLabelStyle, color: ink.ink2 },
      formatter: (value) => formatDecimal2(value),
    },
    xAxis: valueAxis(axisPercent, { name: labels.vol, nameLocation: 'middle', nameGap: 28, nameTextStyle: axisLabelStyle, min: 0 }),
    yAxis: valueAxis(axisPercent, { name: labels.mean, nameLocation: 'middle', nameRotate: 90, nameGap: 44, nameTextStyle: axisLabelStyle, scale: true }),
    series,
  }
}
