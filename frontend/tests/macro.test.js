import { describe, expect, it } from 'vitest'
import { MACRO, MACRO_YEARS } from '../src/lib/macroData.js'
import { MODEL, SAMPLE, SITUATIONS, cholesky, factorsOf, historicalPortfolio, historicalSituations, portfolioSensitivity, runMacro, situationOf } from '../src/lib/macro.js'

const at = (key, year) => MACRO[key][year - MACRO_YEARS[0]]

describe('données macroéconomiques', () => {
  it('une ligne par année de 1929 à 2025, sans trou', () => {
    expect(MACRO_YEARS[0]).toBe(1929)
    expect(MACRO_YEARS).toEqual(Array.from({ length: MACRO_YEARS.length }, (_, i) => 1929 + i))
    expect(MACRO_YEARS[MACRO_YEARS.length - 1]).toBe(2025)
    for (const key of ['inflation', 'rate']) expect(MACRO[key].every(Number.isFinite), key).toBe(true)
    expect(MACRO.growth.slice(1).every(Number.isFinite)).toBe(true)
  })

  it('années connues : inflation de 1974, 1980 et 2022, récessions de 1932 et 2020, taux de fin 2020', () => {
    expect(at('inflation', 1974)).toBeCloseTo(0.1234, 4)
    expect(at('inflation', 1980)).toBeCloseTo(0.1252, 4)
    expect(at('inflation', 2022)).toBeCloseTo(0.0645, 4)
    expect(at('growth', 1932)).toBeLessThan(-0.1)
    expect(at('growth', 2020)).toBeLessThan(0)
    expect(at('rate', 2020)).toBeCloseTo(0.0093, 4)
  })
})

describe('modèle', () => {
  it('facteurs d’une année : inflation, croissance, variation du taux sur l’année', () => {
    expect(factorsOf(2022)).toEqual([at('inflation', 2022), at('growth', 2022), at('rate', 2022) - at('rate', 2021)])
    expect(SAMPLE[0]).toBe(1930)
  })

  it('obligations : une hausse des taux les fait baisser, et les variables les expliquent bien', () => {
    const bonds = MODEL.sensitivities.bonds
    expect(bonds.beta[2]).toBeLessThan(-5)
    expect(bonds.r2).toBeGreaterThan(0.7)
  })

  it('or et immobilier montent avec l’inflation', () => {
    expect(MODEL.sensitivities.gold.beta[0]).toBeGreaterThan(0)
    expect(MODEL.sensitivities.realEstate.beta[0]).toBeGreaterThan(0)
  })

  it('VAR stable : les variables reviennent vers leur moyenne', () => {
    for (let i = 0; i < 3; i++) expect(Math.abs(MODEL.var.A[i][i])).toBeLessThan(1)
  })

  it('Cholesky : L·Lᵀ redonne la covariance', () => {
    const S = MODEL.var.cov
    const L = cholesky(S)
    for (let i = 0; i < 3; i++) for (let j = 0; j < 3; j++) expect(L[i].reduce((s, l, k) => s + l * L[j][k], 0)).toBeCloseTo(S[i][j], 12)
  })

  it('sensibilité d’un portefeuille : somme pondérée des séries', () => {
    const p = portfolioSensitivity({ stocks: 0.6, bonds: 0.4 })
    expect(p.beta[2]).toBeCloseTo(0.6 * MODEL.sensitivities.stocks.beta[2] + 0.4 * MODEL.sensitivities.bonds.beta[2], 12)
    expect(p.residualVol).toBeGreaterThan(0)
  })
})

describe('situations et trajectoires', () => {
  it('huit situations ; chaque année passée en a une', () => {
    expect(SITUATIONS).toHaveLength(8)
    expect(situationOf(0.09, -0.01, 0.01)).toBe('hot-up-recession')
    const all = Object.values(historicalSituations()).flat()
    expect(all.sort()).toEqual([...SAMPLE].sort())
    expect(Object.values(historicalPortfolio({ stocks: 1 })).reduce((s, v) => s + v.years.length, 0)).toBe(SAMPLE.length)
  })

  it('reproductibles ; centiles des variables ordonnés ; monnaie d’aujourd’hui sous la monnaie courante (inflation positive en moyenne)', () => {
    const options = { runs: 300, start: 100_000, contribution: 500, months: 180, goal: 300_000 }
    const a = runMacro({ stocks: 0.6, bonds: 0.4 }, options)
    expect(a.goalChance).toBe(runMacro({ stocks: 0.6, bonds: 0.4 }, options).goalChance)
    expect(a.factors.inflation).toHaveLength(15)
    for (const values of a.factors.rate) for (let k = 1; k < 5; k++) expect(values[k]).toBeGreaterThanOrEqual(values[k - 1])
    expect(a.realFinals[150]).toBeLessThan(a.finals[150])
    expect(Object.values(a.situations).reduce((s, v) => s + v.share, 0)).toBeCloseTo(1, 12)
  })
})
