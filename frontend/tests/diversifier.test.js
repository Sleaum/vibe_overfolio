import { describe, expect, it } from 'vitest'
import { DIVERSIFIERS, defaultRiskFree, diversifierDefaults, diversifierModel, leveredMean, threeAssets } from '../src/lib/diversifier.js'
import { seriesStats } from '../src/lib/parametric.js'

const stats = seriesStats()
const custom = diversifierDefaults('custom', stats)

describe('frontière avec un actif diversifiant', () => {
  it('préremplit les paramètres : historique quand la série existe, hypothèse sinon', () => {
    const gold = diversifierDefaults('gold', stats)
    expect(gold.historical).toBe(true)
    expect(gold.vol).toBeGreaterThan(0)
    expect(Math.abs(gold.corrStocks)).toBeLessThanOrEqual(1)
    expect(diversifierDefaults('bitcoin', stats).historical).toBe(false)
    expect(custom).toMatchObject({ mean: 0.04, vol: 0.1, corrStocks: 0, corrBonds: 0 })
    for (const item of DIVERSIFIERS) expect(diversifierDefaults(item.key, stats).vol, item.key).toBeGreaterThan(0)
  })

  it('matrice des trois actifs symétrique, variances sur la diagonale', () => {
    const assets = threeAssets(stats, custom)
    for (let i = 0; i < 3; i++) {
      expect(assets.cov[i][i]).toBeCloseTo(assets.vol[i] ** 2)
      for (let j = 0; j < 3; j++) expect(assets.cov[i][j]).toBeCloseTo(assets.cov[j][i])
    }
  })

  it('nuage par pas de 5 %, portefeuille tangent au meilleur Sharpe', () => {
    const riskFree = 0.02
    const model = diversifierModel({ stats, params: custom, riskFree, spread: 0.003, leverage: true })
    expect(model.cloud).toHaveLength(231)
    for (const p of model.cloud) expect(p.w.reduce((a, b) => a + b, 0)).toBeCloseTo(1)
    const best = Math.max(...model.cloud.map((p) => p.sharpe))
    expect(model.tangent.sharpe).toBeGreaterThanOrEqual(best - 1e-6)
    expect(model.tangent.w[2]).toBeGreaterThan(0) // un actif non corrélé entre dans le meilleur mélange
  })

  it('levier : prêt sous 1, emprunt au taux sans risque + spread au-dessus', () => {
    const tangent = { mean: 0.0394, vol: 0.05 }
    expect(leveredMean(tangent, 0, 0.02, 0.003)).toBeCloseTo(0.02)
    expect(leveredMean(tangent, 1, 0.02, 0.003)).toBeCloseTo(0.0394)
    expect(leveredMean(tangent, 3, 0.02, 0.003)).toBeCloseTo(3 * 0.0394 - 2 * 0.023) // 7,22 %
  })

  it('levier jusqu’à la volatilité des actions, et sans levier rien de plus', () => {
    const on = diversifierModel({ stats, params: custom, riskFree: defaultRiskFree(stats), spread: 0.003, leverage: true })
    expect(on.toStocksVol.vol).toBeCloseTo(on.stocks.vol)
    expect(on.line[0].mean).toBeCloseTo(defaultRiskFree(stats))
    const off = diversifierModel({ stats, params: custom, riskFree: defaultRiskFree(stats), spread: 0.003, leverage: false })
    expect(off.line).toEqual([])
    expect(off.toStocksVol).toBeNull()
  })
})
