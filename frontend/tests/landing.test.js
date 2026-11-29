import { beforeAll, describe, expect, it } from 'vitest'
import { donutOption } from '../src/lib/charts/assetDonut.js'
import budgetFlow from '../src/lib/charts/budgetFlow.js'
import { envelopeInstruments } from '../src/lib/charts/envelopes.js'
import flowCurrency from '../src/lib/charts/flowCurrency.js'
import { monthsChart } from '../src/lib/charts/returns.js'
import { fanOption } from '../src/lib/charts/simulationFan.js'
import { volatilityChart } from '../src/lib/charts/volatility.js'
import { computeReturns, readFlows, readWealth } from '../src/lib/returns.js'
import { sampleBudget, sampleFan, samplePositions } from '../src/lib/sample.js'
import { buildSnapshot } from '../src/lib/snapshot.js'
import { buildStrategy } from '../src/lib/strategy.js'

// La vitrine de la page de présentation (ChartsGallery.vue) passe le portefeuille fictif aux vrais graphiques :
// si une spécification change de colonnes, la vitrine ne doit pas se retrouver vide sans que personne ne le voie.
describe('vitrine des graphiques : données fictives', () => {
  let sample
  beforeAll(() => {
    sample = samplePositions()
  })

  it.each([
    ['Patrimoine par devise', () => flowCurrency.build(sample.history)],
    ['Enveloppes et instruments', () => envelopeInstruments.build(sample.portfolio)],
    ['Volatilité sur 1 an', () => volatilityChart(12).build(sample.history)],
    ['Budget', () => budgetFlow.build(sampleBudget())],
  ])('%s se construit', (_, build) => {
    const model = build()
    expect(model.empty).toBeUndefined()
    expect(model.option?.series?.length).toBeGreaterThan(0)
  })

  it('Patrimoine par devise : EUR, USD et CHF', () => {
    expect(flowCurrency.build(sample.history).option.series.map((serie) => serie.name)).toEqual(['EUR', 'USD', 'CHF'])
  })

  it('Ton patrimoine : quatre types d’actifs', () => {
    const model = buildSnapshot(sample.portfolio, null, sample.portfolio.rows[0].Date)
    expect(model.parts).toHaveLength(4)
    expect(donutOption(model.parts, model.total, 'Total').series.length).toBeGreaterThan(0)
  })

  it('Performance par mois : des mois en hausse et en baisse', () => {
    const result = computeReturns(readWealth(sample.history).points, readFlows(sample.inout))
    const rates = result.steps.map((step) => step.rate).filter((rate) => rate !== null)
    expect(rates.some((rate) => rate > 0) && rates.some((rate) => rate < 0)).toBe(true)
    expect(monthsChart(result).option.series[0].data.length).toBe(rates.length)
  })

  it('Carte du monde : plusieurs pays', () => {
    expect(buildStrategy(sample.portfolio).map.countries.length).toBeGreaterThanOrEqual(5)
  })

  it('Monte Carlo : éventail croissant, fourchettes dans l’ordre', () => {
    const { points, goal } = sampleFan()
    expect(points).toHaveLength(21)
    for (const point of points) expect([...point.values].sort((a, b) => a - b)).toEqual(point.values)
    expect(points.at(-1).values[2]).toBeGreaterThan(points[0].values[2])
    expect(fanOption(points, goal).series.length).toBeGreaterThan(0)
  })
})
