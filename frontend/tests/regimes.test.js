import { describe, expect, it } from 'vitest'
import { RETURNS, YEARS } from '../src/lib/backtestData.js'
import { CRISIS_BUCKETS, MODEL, crisisEffect, duration, fitRegimes, regimePortfolio, runRegimes, stationary } from '../src/lib/regimes.js'

const crisisYears = () => YEARS.filter((_, t) => MODEL.gamma[t][1] > 0.5)

describe('estimation des deux régimes', () => {
  it('expansion : moyenne la plus forte ; crise : moyenne négative', () => {
    expect(MODEL.mean[0]).toBeGreaterThan(MODEL.mean[1])
    expect(MODEL.mean[1]).toBeLessThan(0)
    for (const row of MODEL.P) expect(row[0] + row[1]).toBeCloseTo(1, 12)
  })

  it('les grandes crises sont classées en crise : 1929-1932, 1974, 2002, 2008', () => {
    for (const year of [1930, 1931, 1974, 2002, 2008]) expect(crisisYears()).toContain(year)
    expect(crisisYears()).not.toContain(1995)
  })

  it('vraisemblance presque égale à celle du découpage « années fastes contre années ordinaires »', () => {
    // Le même algorithme parti d'années fastes trouve un autre découpage, sans régime de crise, à peine plus probable
    const boom = fitRegimes(RETURNS.stocks, { start: { mean: [0.3, 0.05], vol: [0.1, 0.2] } })
    expect(boom.mean[1]).toBeGreaterThan(0)
    expect(Math.abs(boom.loglik - MODEL.loglik)).toBeLessThan(0.5)
  })

  it('durée moyenne 1 / (1 - p), part du temps stationnaire', () => {
    expect(duration([[0.9, 0.1], [0.5, 0.5]], 0)).toBeCloseTo(10, 12)
    expect(stationary([[0.9, 0.1], [0.5, 0.5]])[1]).toBeCloseTo(0.1 / 0.6, 12)
  })

  it('probabilités de régime : deux par année, de somme 1', () => {
    expect(MODEL.gamma).toHaveLength(YEARS.length)
    for (const g of MODEL.gamma) expect(g[0] + g[1]).toBeCloseTo(1, 10)
  })
})

describe('portefeuille et trajectoires', () => {
  const weights = { stocks: 0.6, bonds: 0.4 }

  it('dans la crise, un 60/40 rapporte moins qu’en expansion', () => {
    const [expansion, crisis] = MODEL.series.map((regime) => regimePortfolio(weights, regime))
    expect(crisis.mean).toBeLessThan(expansion.mean)
  })

  it('reproductibles ; une part d’années en crise par tirage', () => {
    const options = { runs: 300, start: 100_000, contribution: 500, months: 120, goal: 200_000 }
    const a = runRegimes(weights, options)
    expect(a.goalChance).toBe(runRegimes(weights, options).goalChance)
    expect(a.outcomes).toHaveLength(300)
    for (const o of a.outcomes) expect(o.share).toBeGreaterThanOrEqual(0)
  })

  it('effet du temps en crise : groupes qui couvrent tous les tirages', () => {
    const outcomes = [
      { share: 0, final: 10, reached: true },
      { share: 0.2, final: 8, reached: true },
      { share: 0.5, final: 3, reached: false },
      { share: 1, final: 1, reached: false },
    ]
    const groups = crisisEffect(outcomes)
    expect(groups).toHaveLength(CRISIS_BUCKETS.length)
    expect(groups.reduce((s, g) => s + g.share, 0)).toBeCloseTo(1, 12)
    expect(groups[0]).toMatchObject({ chance: 1, median: 10 })
    expect(groups[3]).toMatchObject({ chance: 0, share: 0.5 })
  })
})
