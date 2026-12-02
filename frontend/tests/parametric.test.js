import { describe, expect, it } from 'vitest'
import { RETURNS } from '../src/lib/backtestData.js'
import { LEVELS, PARAM_SERIES, frontier, minVariance, portfolioStats, sameReturn, sameRisk, seriesStats, toVector, valueAtRisk } from '../src/lib/parametric.js'

const stats = seriesStats()
const sum = (w) => w.reduce((s, x) => s + x, 0)

describe('paramètres tirés des rendements annuels', () => {
  it('moyenne et volatilité (écart type sur n - 1) de chaque série', () => {
    const list = RETURNS.stocks
    const mean = list.reduce((s, r) => s + r, 0) / list.length
    const vol = Math.sqrt(list.reduce((s, r) => s + (r - mean) ** 2, 0) / (list.length - 1))
    const i = PARAM_SERIES.indexOf('stocks')
    expect(stats.mean[i]).toBeCloseTo(mean, 12)
    expect(stats.vol[i]).toBeCloseTo(vol, 12)
  })

  it('corrélations : 1 sur la diagonale, symétriques, entre -1 et 1', () => {
    stats.corr.forEach((row, i) =>
      row.forEach((c, j) => {
        expect(c).toBeCloseTo(stats.corr[j][i], 12)
        expect(Math.abs(c)).toBeLessThanOrEqual(1 + 1e-12)
        if (i === j) expect(c).toBeCloseTo(1, 12)
      }),
    )
  })

  it('période plus courte : moins d’années', () => {
    expect(seriesStats(2000, 2025).years).toBe(26)
  })
})

describe('portefeuille, VaR et CVaR', () => {
  it('rendement w·μ et volatilité √(w·Σ·w) ; une seule série : ses propres chiffres', () => {
    const i = PARAM_SERIES.indexOf('bonds')
    const p = portfolioStats(toVector({ bonds: 1 }), stats)
    expect(p.mean).toBeCloseTo(stats.mean[i], 12)
    expect(p.vol).toBeCloseTo(stats.vol[i], 12)
  })

  it('VaR = -(μ - z·σ), CVaR = -(μ - σ·φ(z) / (1 - c)) ; CVaR ≥ VaR ; un mois : μ / 12 et σ / √12', () => {
    const [l95, l99] = LEVELS
    const year = valueAtRisk(0.08, 0.2, 1, l95)
    expect(year.var).toBeCloseTo(-(0.08 - 1.6448536269514722 * 0.2), 10)
    expect(year.cvar).toBeCloseTo(-(0.08 - (0.2 * Math.exp(-(1.6448536269514722 ** 2) / 2)) / Math.sqrt(2 * Math.PI) / 0.05), 10)
    expect(valueAtRisk(0.08, 0.2, 1, l99).cvar).toBeGreaterThan(valueAtRisk(0.08, 0.2, 1, l99).var)
    expect(valueAtRisk(0.08, 0.2, 1 / 12, l95).var).toBeCloseTo(-(0.08 / 12 - 1.6448536269514722 * 0.2 / Math.sqrt(12)), 10)
    expect(valueAtRisk(0.5, 0.01, 1, l95).var).toBe(0)
  })
})

describe('frontière efficiente', () => {
  it('poids positifs de somme 1, et le rendement visé est atteint', () => {
    const target = 0.08
    const w = minVariance(stats, target)
    expect(w.every((x) => x >= 0)).toBe(true)
    expect(sum(w)).toBeCloseTo(1, 10)
    expect(portfolioStats(w, stats).mean).toBeCloseTo(target, 8)
  })

  it('variance minimale : aucune répartition testée au hasard ne fait moins', () => {
    const gmv = portfolioStats(minVariance(stats), stats).vol
    let seed = 7
    const random = () => ((seed = (seed * 16807) % 2147483647) / 2147483647)
    for (let k = 0; k < 500; k++) {
      const raw = PARAM_SERIES.map(() => random())
      const w = raw.map((x) => x / sum(raw))
      expect(portfolioStats(w, stats).vol).toBeGreaterThanOrEqual(gmv - 1e-9)
    }
  })

  it('la courbe monte : plus de risque, plus de rendement', () => {
    const curve = frontier(stats)
    for (let k = 1; k < curve.length; k++) {
      expect(curve[k].mean).toBeGreaterThan(curve[k - 1].mean)
      expect(curve[k].vol).toBeGreaterThanOrEqual(curve[k - 1].vol - 1e-9)
    }
  })

  it('60/40 : même risque, rendement au moins égal ; même rendement, risque au plus égal', () => {
    const p = portfolioStats(toVector({ stocks: 0.6, bonds: 0.4 }), stats)
    const risk = sameRisk(stats, p.vol)
    expect(risk.vol).toBeCloseTo(p.vol, 4)
    expect(risk.mean).toBeGreaterThanOrEqual(p.mean - 1e-9)
    const ret = sameReturn(stats, p.mean)
    expect(ret.mean).toBeCloseTo(p.mean, 8)
    expect(ret.vol).toBeLessThanOrEqual(p.vol + 1e-9)
  })
})
