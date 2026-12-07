// Corrélation entre placements de la page Volatility (lib/charts/correlation.js).
import { describe, expect, it } from 'vitest'
import { MIN_COMMON, correlations, pearson } from '../src/lib/charts/correlation.js'

const months = ['2026-01', '2026-02', '2026-03', '2026-04', '2026-05', '2026-06', '2026-07', '2026-08']
function history(prices) {
  const rows = []
  for (const [ticker, list] of Object.entries(prices)) {
    list.forEach((price, i) => rows.push({ Date: `${months[i]}-28`, Asset: 'public equity', Ticker: ticker, Quantity: 10, 'Assets Master Currency': price * 10 }))
  }
  rows.push({ Date: '2026-08-28', Asset: 'fiat', Ticker: 'EUR', Quantity: 1, 'Assets Master Currency': 5000 })
  return { name: 'history', columns: ['Date', 'Asset', 'Ticker', 'Quantity', 'Assets Master Currency'], rows }
}

describe('pearson', () => {
  it('1 pour deux séries proportionnelles, −1 pour opposées, null sous le minimum', () => {
    const xs = [1, 2, 3, 4, 5, 6]
    expect(pearson(xs, xs.map((x) => 2 * x))).toBeCloseTo(1)
    expect(pearson(xs, xs.map((x) => -x))).toBeCloseTo(-1)
    expect(pearson(xs.slice(0, MIN_COMMON - 1), xs.slice(0, MIN_COMMON - 1))).toBeNull()
  })
})

describe('correlations', () => {
  it('prix qui bougent ensemble ou en sens contraire ; liquidités écartées ; du plus gros au plus petit', () => {
    const a = [100, 110, 99, 120, 115, 130, 125, 140]
    const b = a.map((p) => p * 2)
    const c = [100, 90, 101, 85, 90, 80, 84, 75]
    const result = correlations(history({ A: a, B: b, C: c }))
    expect(result.tickers.map((item) => item.name)).toEqual(['B', 'A', 'C'])
    expect(result.matrix[0][1].value).toBeCloseTo(1)
    expect(result.matrix[1][2].value).toBeLessThan(-0.9)
    expect(result.matrix[0][0].common).toBe(7)
  })
})
