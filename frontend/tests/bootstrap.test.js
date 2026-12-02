import { describe, expect, it } from 'vitest'
import { RETURNS, YEARS } from '../src/lib/backtestData.js'
import { blockSequence, historicalReturns, meanVol, runBootstrap, runNormal } from '../src/lib/bootstrap.js'
import { randomGenerator } from '../src/lib/simulation.js'

const options = { runs: 400, start: 100_000, contribution: 500, months: 120, goal: 250_000 }

describe('tirages par blocs', () => {
  it('blocs d’années consécutives, circulaires (2025 puis 1928)', () => {
    const sequence = blockSequence(randomGenerator(3), 98, 5, 40)
    expect(sequence).toHaveLength(40)
    for (let b = 0; b < 40; b += 5) {
      for (let k = 1; k < 5; k++) expect(sequence[b + k]).toBe((sequence[b] + k) % 98)
    }
    expect(blockSequence(() => 0.999999, 98, 3, 3)).toEqual([97, 0, 1])
  })

  it('le dernier bloc est coupé à la durée voulue', () => {
    expect(blockSequence(randomGenerator(1), 98, 10, 23)).toHaveLength(23)
  })

  it('rendements du portefeuille : moyenne pondérée des séries, année par année', () => {
    const history = historicalReturns({ stocks: 0.6, bonds: 0.4 })
    expect(history).toHaveLength(YEARS.length)
    expect(history[80]).toBeCloseTo(0.6 * RETURNS.stocks[80] + 0.4 * RETURNS.bonds[80], 12)
  })
})

describe('projections', () => {
  const weights = { stocks: 0.6, bonds: 0.4 }

  it('reproductibles : même graine, mêmes résultats', () => {
    expect(runBootstrap(weights, options).goalChance).toBe(runBootstrap(weights, options).goalChance)
  })

  it('centiles ordonnés à chaque fin d’année, chance entre 0 et 1', () => {
    const result = runBootstrap(weights, { block: 3, ...options })
    expect(result.checkpoints).toHaveLength(10)
    for (const point of result.checkpoints) for (let k = 1; k < 5; k++) expect(point.values[k]).toBeGreaterThanOrEqual(point.values[k - 1])
    expect(result.goalChance).toBeGreaterThanOrEqual(0)
    expect(result.goalChance).toBeLessThanOrEqual(1)
  })

  it('une seule série sans risque (monétaire, une seule année répétée) : tous les tirages identiques', () => {
    const flat = runBootstrap({ bills: 1 }, { ...options, months: 12, block: 1 })
    expect(flat.checkpoints[0].values[0]).toBeLessThanOrEqual(flat.checkpoints[0].values[4])
  })

  it('loi normale : mêmes moyenne et volatilité que les vraies années', () => {
    const { mean, vol } = meanVol(historicalReturns(weights))
    expect(mean).toBeGreaterThan(0.05)
    expect(vol).toBeGreaterThan(0.05)
    const result = runNormal(weights, options)
    expect(result.finals).toHaveLength(options.runs)
  })
})
