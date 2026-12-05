import { describe, expect, it } from 'vitest'
import { DIVERSIFIERS, buildAssets, correlationsConsistent, defaultRiskFree, diversifierDefaults, diversifierModel, heldSeries, leveredMean } from '../src/lib/diversifier.js'
import { PARAM_SERIES, portfolioStats, seriesStats } from '../src/lib/parametric.js'

const stats = seriesStats()
const vector = (weights) => PARAM_SERIES.map((s) => weights[s] ?? 0)
// Un portefeuille sans obligations : actions, immobilier, monétaire, un peu d'or
const mine = vector({ stocks: 0.5, realEstate: 0.35, bills: 0.1, gold: 0.05 })
const run = (key, extra = {}) =>
  diversifierModel({ stats, weights: mine, key, params: diversifierDefaults(key, stats, mine), riskFree: 0.02, spread: 0.003, leverage: true, ...extra })

describe('frontière : les actifs de ton portefeuille et un actif ajouté', () => {
  it('chaque série détenue est un actif ; pas d’obligations ajoutées', () => {
    expect(heldSeries(mine, 'custom')).toEqual(['stocks', 'bills', 'realEstate', 'gold'])
    const assets = buildAssets(stats, mine, 'custom', diversifierDefaults('custom', stats, mine))
    expect(assets.series).not.toContain('bonds')
    expect(assets.mean).toHaveLength(5)
    expect(assets.base.reduce((a, b) => a + b, 0)).toBeCloseTo(1)
    expect(assets.base[4]).toBe(0) // l'actif ajouté n'est pas encore détenu
  })

  it('un actif ajouté déjà détenu (or) reprend sa part du portefeuille', () => {
    const assets = buildAssets(stats, mine, 'gold', diversifierDefaults('gold', stats, mine))
    expect(assets.series).not.toContain('gold')
    expect(assets.base[assets.base.length - 1]).toBeCloseTo(0.05)
  })

  it('ton portefeuille tel quel : mêmes rendement et volatilité que ses séries', () => {
    expect(run('custom').base.mean).toBeCloseTo(portfolioStats(mine, stats).mean)
    expect(run('custom').base.vol).toBeCloseTo(portfolioStats(mine, stats).vol)
  })

  it('préremplit une corrélation par actif : historique ou hypothèse', () => {
    const gold = diversifierDefaults('gold', stats, mine)
    expect(gold.historical).toBe(true)
    expect(gold.corr.stocks).toBeCloseTo(stats.corr[PARAM_SERIES.indexOf('stocks')][PARAM_SERIES.indexOf('gold')])
    const btc = diversifierDefaults('bitcoin', stats, mine)
    expect(btc).toMatchObject({ historical: false, corr: { stocks: 0.3, bills: 0.1, realEstate: 0, gold: 0 } })
  })

  it('meilleur Sharpe : avec l’actif ≥ sans lui ≥ ton portefeuille tel quel', () => {
    for (const item of DIVERSIFIERS) {
      const model = run(item.key, { leverage: false })
      expect(model.cloud.length).toBe(1500)
      for (const p of model.cloud.slice(0, 50)) expect(p.w.reduce((a, b) => a + b, 0)).toBeCloseTo(1)
      expect(model.tangent.sharpe, item.key).toBeGreaterThanOrEqual(model.without.tangent.sharpe - 1e-6)
      expect(model.without.tangent.sharpe, item.key).toBeGreaterThanOrEqual(model.base.sharpe - 1e-6)
      expect(model.consistent).toBe(true)
    }
  })

  it('corrélations impossibles signalées', () => {
    expect(correlationsConsistent([[1, 0.9, 0.9], [0.9, 1, -0.9], [0.9, -0.9, 1]])).toBe(false)
    expect(correlationsConsistent([[1, 0.2], [0.2, 1]])).toBe(true)
  })

  it('levier : prêt sous 1, emprunt au taux sans risque + spread au-dessus ; repères', () => {
    const tangent = { mean: 0.0394, vol: 0.05 }
    expect(leveredMean(tangent, 3, 0.02, 0.003)).toBeCloseTo(3 * 0.0394 - 2 * 0.023)
    const model = run('gold', { riskFree: defaultRiskFree(stats) })
    expect(model.sameVol.vol).toBeCloseTo(model.base.vol)
    expect(model.sameReturn.mean).toBeCloseTo(model.base.mean)
    expect(run('gold', { leverage: false }).line).toEqual([])
  })
})
