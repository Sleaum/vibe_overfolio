import { describe, expect, it } from 'vitest'
import { DIVERSIFIERS, defaultRiskFree, diversifierDefaults, diversifierModel, leveredMean, portfolioAsset } from '../src/lib/diversifier.js'
import { PARAM_SERIES, portfolioStats, seriesStats } from '../src/lib/parametric.js'

const stats = seriesStats()
const vector = (weights) => PARAM_SERIES.map((s) => weights[s] ?? 0)
// Un portefeuille sans obligations : actions, immobilier, monétaire
const mine = vector({ stocks: 0.5, realEstate: 0.4, bills: 0.1 })
const run = (key, extra = {}) =>
  diversifierModel({ stats, weights: mine, params: diversifierDefaults(key, stats, mine), riskFree: 0.02, spread: 0.003, leverage: true, ...extra })

describe('frontière : ton portefeuille et un actif ajouté', () => {
  it('le portefeuille est pris tel quel, sans obligations ajoutées', () => {
    const base = portfolioAsset(stats, mine)
    expect(base).toEqual(portfolioStats(mine, stats))
    expect(run('gold').base.w).toEqual([1, 0])
  })

  it('préremplit : historique (corrélation calculée avec le portefeuille) ou hypothèse', () => {
    const gold = diversifierDefaults('gold', stats, mine)
    expect(gold.historical).toBe(true)
    const g = PARAM_SERIES.indexOf('gold')
    const cov = mine.reduce((sum, w, i) => sum + w * stats.cov[i][g], 0)
    expect(gold.corr).toBeCloseTo(cov / (portfolioAsset(stats, mine).vol * stats.vol[g]))
    // Hypothèse « sur mesure » : corrélations nulles avec actions et obligations, donc avec le portefeuille
    expect(diversifierDefaults('custom', stats, mine)).toMatchObject({ mean: 0.04, vol: 0.1, corr: 0, historical: false })
    // Bitcoin : lié aux actions (0,3), donc positivement au portefeuille
    expect(diversifierDefaults('bitcoin', stats, mine).corr).toBeGreaterThan(0)
    for (const item of DIVERSIFIERS) {
      const p = diversifierDefaults(item.key, stats, mine)
      expect(Math.abs(p.corr), item.key).toBeLessThanOrEqual(1)
    }
  })

  it('mélanges par pas de 2 %, portefeuille tangent jamais moins bon que le portefeuille seul', () => {
    for (const item of DIVERSIFIERS) {
      const model = run(item.key, { leverage: false })
      expect(model.cloud).toHaveLength(51)
      for (const p of model.cloud) expect(p.w[0] + p.w[1]).toBeCloseTo(1)
      expect(model.tangent.sharpe, item.key).toBeGreaterThanOrEqual(model.base.sharpe - 1e-9)
      expect(model.tangent.sharpe).toBeGreaterThanOrEqual(Math.max(...model.cloud.map((p) => p.sharpe)) - 1e-6)
    }
  })

  it('un actif non corrélé entre dans le meilleur mélange', () => {
    expect(run('custom').tangent.w[1]).toBeGreaterThan(0)
  })

  it('levier : prêt sous 1, emprunt au taux sans risque + spread au-dessus', () => {
    const tangent = { mean: 0.0394, vol: 0.05 }
    expect(leveredMean(tangent, 0, 0.02, 0.003)).toBeCloseTo(0.02)
    expect(leveredMean(tangent, 1, 0.02, 0.003)).toBeCloseTo(0.0394)
    expect(leveredMean(tangent, 3, 0.02, 0.003)).toBeCloseTo(3 * 0.0394 - 2 * 0.023) // 7,22 %
  })

  it('repères : même volatilité et même rendement que le portefeuille ; rien sans levier', () => {
    const model = run('gold', { riskFree: defaultRiskFree(stats) })
    expect(model.sameVol.vol).toBeCloseTo(model.base.vol)
    expect(model.sameReturn.mean).toBeCloseTo(model.base.mean)
    expect(model.line[0].mean).toBeCloseTo(defaultRiskFree(stats))
    const off = run('gold', { leverage: false })
    expect(off.line).toEqual([])
    expect(off.sameVol).toBeNull()
  })
})
