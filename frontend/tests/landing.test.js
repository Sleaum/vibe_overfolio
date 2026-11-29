import { describe, expect, it } from 'vitest'
import budgetFlow from '../src/lib/charts/budgetFlow.js'
import { envelopeTypes } from '../src/lib/charts/envelopes.js'
import flowAllocation from '../src/lib/charts/flowAllocation.js'
import flowVariation from '../src/lib/charts/flowVariation.js'
import { wealthChart } from '../src/lib/charts/returns.js'
import { fanOption } from '../src/lib/charts/simulationFan.js'
import { computeReturns, readFlows, readWealth } from '../src/lib/returns.js'
import { sampleAssetHistory, sampleBudget, sampleEnvelopes, sampleFan, sampleInout } from '../src/lib/sample.js'

// La vitrine de la page de présentation (ChartsGallery.vue) passe les tables fictives aux vrais graphiques :
// si une spécification change de colonnes, la vitrine ne doit pas se retrouver vide sans que personne ne le voie.
describe('vitrine des graphiques : données fictives', () => {
  const history = sampleAssetHistory()

  it.each([
    ['Flow : répartition', () => flowAllocation.build(history)],
    ['Flow : variation mensuelle', () => flowVariation.build(history)],
    ['Envelopes : types', () => envelopeTypes.build(sampleEnvelopes())],
    ['Budget', () => budgetFlow.build(sampleBudget())],
  ])('%s se construit', (_, build) => {
    const model = build()
    expect(model.empty).toBeUndefined()
    expect(model.option?.series?.length).toBeGreaterThan(0)
  })

  it('Performance : patrimoine et versements, avec un gain', () => {
    const result = computeReturns(readWealth(history).points, readFlows(sampleInout()))
    expect(result).not.toBeNull()
    expect(result.gain).toBeGreaterThan(0)
    expect(wealthChart(result).option.series.length).toBeGreaterThan(0)
  })

  it('Simulation : éventail croissant, fourchettes dans l’ordre', () => {
    const { points, goal } = sampleFan()
    expect(points).toHaveLength(21)
    for (const point of points) expect([...point.values].sort((a, b) => a - b)).toEqual(point.values)
    expect(points.at(-1).values[2]).toBeGreaterThan(points[0].values[2])
    expect(fanOption(points, goal).series.length).toBeGreaterThan(0)
  })
})
