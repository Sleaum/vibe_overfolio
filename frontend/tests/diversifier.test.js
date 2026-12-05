import { describe, expect, it } from 'vitest'
import { DIVERSIFIERS, DIVERSIFIER_PERIODS, buildAssets, correlationsConsistent, defaultRiskFree, diversifierDefaults, diversifierModel, heldSeries, leveredMean, periodStats, portfolioWeights } from '../src/lib/diversifier.js'
import { BITCOIN_RETURNS } from '../src/lib/bitcoinData.js'
import { PARAM_SERIES, portfolioStats, seriesStats } from '../src/lib/parametric.js'

const stats = periodStats(...DIVERSIFIER_PERIODS.all)
const vector = (weights) => PARAM_SERIES.map((s) => weights[s] ?? 0)
// Un portefeuille sans obligations : actions, immobilier, monétaire, un peu d'or
const mine = vector({ stocks: 0.5, realEstate: 0.35, bills: 0.1, gold: 0.05 })
const run = (key, extra = {}) =>
  diversifierModel({ stats, weights: mine, key, params: diversifierDefaults(key, stats, mine), riskFree: 0.02, spread: 0.003, leverage: true, ...extra })

describe('frontière : les actifs de ton portefeuille et un actif ajouté', () => {
  it('chaque série détenue est un actif ; pas d’obligations ajoutées', () => {
    expect(heldSeries(stats, mine, 'custom')).toEqual(['stocks', 'bills', 'realEstate', 'gold'])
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

describe('10 dernières années : le bitcoin entre dans le calcul', () => {
  const [from, to] = DIVERSIFIER_PERIODS.last10
  const recent = periodStats(from, to)

  it('mêmes chiffres que lib/parametric.js pour les séries de Damodaran', () => {
    const same = seriesStats(from, to)
    expect(stats.series).toEqual(PARAM_SERIES)
    expect(recent.mean.slice(0, 6)).toEqual(same.mean)
    expect(recent.vol[0]).toBeCloseTo(same.vol[0])
  })

  it('le bitcoin n’apparaît que si chaque année de la période a un rendement', () => {
    expect(recent.series).toContain('bitcoin')
    expect(to - from + 1).toBe(10)
    const b = recent.series.indexOf('bitcoin')
    const years = Array.from({ length: 10 }, (_, k) => Math.log(1 + BITCOIN_RETURNS[from + k])) // rendements logarithmiques
    expect(recent.mean[b]).toBeCloseTo(years.reduce((a, x) => a + x, 0) / 10)
    expect(periodStats(...DIVERSIFIER_PERIODS.last20).series).not.toContain('bitcoin')
  })

  it('onglet Bitcoin : historique sur 10 ans, hypothèse sinon', () => {
    const w = portfolioWeights(recent, { weights: { stocks: 1 }, excluded: 0 }).weights
    expect(diversifierDefaults('bitcoin', recent, w).historical).toBe(true)
    expect(diversifierDefaults('bitcoin', stats, mine).historical).toBe(false)
  })

  it('tes cryptos comptent comme du bitcoin au lieu d’être mises de côté', () => {
    const testable = { weights: { stocks: 0.6, realEstate: 0.4 }, excluded: 0.2 } // 20 % sans série, dont 15 % de cryptos
    const { weights, excluded } = portfolioWeights(recent, testable, 0.15)
    const at = (name) => weights[recent.series.indexOf(name)]
    expect(at('bitcoin')).toBeCloseTo(0.15 / 0.95)
    expect(at('stocks')).toBeCloseTo((0.6 * 0.8) / 0.95)
    expect(excluded).toBeCloseTo(0.05)
    // Sans bitcoin dans la période : rien ne change
    const old = portfolioWeights(stats, testable, 0.15)
    expect(old.excluded).toBeCloseTo(0.2)
    expect(old.weights.reduce((a, b) => a + b, 0)).toBeCloseTo(1)
  })
})
