// Graphique « Frontière avec un actif diversifiant » (page Models > Diversifier, components/models/DiversifierFrontier.vue) :
// nuage des répartitions actions / obligations / diversifiant coloré par ratio de Sharpe, frontière efficiente,
// portefeuille tangent, droite de levier (en rouge là où elle passe sous la frontière), portefeuille tangent levé à la
// volatilité des actions et levier à rendement égal aux actions, actifs seuls en points gris. En gris pointillé, la
// frontière des actions et obligations seules (sans le diversifiant), son portefeuille tangent, et le 60/40.

import { axisLabelStyle, baseOption, legendTop, tooltipBox, tooltipHtml, valueAxis } from '../chartTheme.js'
import { axisPercent, formatDecimal2, percent } from '../format.js'
import { BLUE, BLUES, CONTEXT, NEGATIVE, NEGATIVE_2, chartInk } from '../palette.js'

const pct = (x) => Math.round(x * 10000) / 100 // fraction -> points de %

/**
 * model : diversifierModel() (lib/diversifier.js) ; labels : textes traduits
 * { mean, vol, sharpe, sharpeHigh, sharpeLow, cloud, frontier, without, reference, tangent, line, below, levered, equalReturn,
 *   assets, names: [actions, obligations, diversifiant], leverage }.
 */
export function diversifierOption(model, labels, ink = chartInk()) {
  const weightsRows = (w) => w.map((x, i) => ({ label: labels.names[i], value: percent(x) }))
  const pointTip = (title, p, extra = []) =>
    tooltipHtml(title, [
      { label: labels.mean, value: percent(p.mean), strong: true },
      { label: labels.vol, value: percent(p.vol) },
      ...extra,
    ])

  const sharpes = model.cloud.map((p) => p.sharpe)
  const low = Math.min(...sharpes)
  const high = Math.max(...sharpes, model.tangent?.sharpe ?? -Infinity)

  /** @type {any[]} séries de types variés (nuage, courbes, repères) */
  const series = [
    {
      name: labels.cloud,
      type: 'scatter',
      symbolSize: 7,
      z: 2,
      data: model.cloud.map((p) => ({ value: [pct(p.vol), pct(p.mean), p.sharpe], p })),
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
      smooth: true,
      lineStyle: { width: 2.5, color: ink.ink },
      itemStyle: { color: ink.ink },
      data: model.curve.map((p) => [pct(p.vol), pct(p.mean)]),
      tooltip: { show: false },
    },
    // Sans le diversifiant : frontière actions + obligations, et son portefeuille tangent (même nom : une entrée de légende)
    {
      name: labels.without,
      type: 'line',
      z: 2,
      symbol: 'none',
      smooth: true,
      lineStyle: { width: 1.5, type: 'dashed', color: CONTEXT },
      itemStyle: { color: CONTEXT },
      data: model.without.curve.map((p) => [pct(p.vol), pct(p.mean)]),
      tooltip: { show: false },
    },
    ...(model.without.tangent
      ? [
          {
            name: labels.without,
            type: 'scatter',
            z: 5,
            symbol: 'pin',
            symbolSize: 20,
            itemStyle: { color: CONTEXT, borderColor: ink.surface, borderWidth: 1 },
            data: [{ value: [pct(model.without.tangent.vol), pct(model.without.tangent.mean)], p: model.without.tangent }],
            tooltip: {
              formatter: (params) =>
                pointTip(`${labels.withoutTangent} · ${labels.sharpe} ${formatDecimal2(params.data.p.sharpe)}`, params.data.p, weightsRows(params.data.p.w)),
            },
          },
        ]
      : []),
    {
      name: labels.reference,
      type: 'scatter',
      z: 5,
      symbol: 'rect',
      symbolSize: 10,
      itemStyle: { color: ink.ink2, borderColor: ink.surface, borderWidth: 1 },
      data: [{ value: [pct(model.reference.vol), pct(model.reference.mean)], p: model.reference }],
      tooltip: {
        formatter: (params) => pointTip(labels.reference, params.data.p, [{ label: labels.sharpe, value: formatDecimal2(params.data.p.sharpe) }]),
      },
    },
    {
      name: labels.assets,
      type: 'scatter',
      z: 4,
      symbolSize: 10,
      itemStyle: { color: CONTEXT },
      label: { show: true, position: 'right', formatter: (params) => params.data.name, ...axisLabelStyle },
      data: model.assets.mean.map((mean, i) => ({ name: labels.names[i], value: [pct(model.assets.vol[i]), pct(mean)], p: { mean, vol: model.assets.vol[i] } })),
      tooltip: { formatter: (params) => pointTip(params.data.name, params.data.p) },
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
        data: model.line.map((p) => [pct(p.vol), pct(p.mean)]),
        tooltip: { show: false },
      },
      // Morceaux de la droite sous la frontière : emprunter y rapporte moins qu'un portefeuille sans levier
      ...model.below.map((run, k) => ({
        name: labels.below,
        id: `below-${k}`,
        type: 'line',
        z: 4,
        symbol: 'none',
        lineStyle: { width: 3, color: NEGATIVE },
        itemStyle: { color: NEGATIVE },
        data: run.map((p) => [pct(p.vol), pct(p.mean)]),
        tooltip: { show: false },
      })),
    )
    const marks = [
      model.toStocksVol && { name: labels.levered, symbol: 'diamond', color: BLUE, p: model.toStocksVol },
      model.toStocksReturn && { name: labels.equalReturn, symbol: 'triangle', color: BLUE, p: model.toStocksReturn },
    ].filter(Boolean)
    for (const mark of marks) {
      series.push({
        name: mark.name,
        type: 'scatter',
        z: 6,
        symbol: mark.symbol,
        symbolSize: 15,
        itemStyle: { color: mark.color, borderColor: ink.surface, borderWidth: 1.5 },
        data: [{ value: [pct(mark.p.vol), pct(mark.p.mean)], p: mark.p }],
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
      data: [{ value: [pct(model.tangent.vol), pct(model.tangent.mean)], p: model.tangent }],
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
    // Couleur du nuage : ratio de Sharpe, du bleu pâle (faible) au bleu nuit (élevé)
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
