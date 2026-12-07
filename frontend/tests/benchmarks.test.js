// ETF de comparaison de la page Performance (lib/benchmarks.js) : choix enregistré et performance cumulée d'un ETF
// aux dates des relevés.
import { describe, expect, it } from 'vitest'
import { DEFAULT_BENCHMARKS, alignBenchmark, parseBenchmarks } from '../src/lib/benchmarks.js'

describe('parseBenchmarks', () => {
  it('garde les ETF connus, sans doublon, dans l’ordre', () => {
    expect(parseBenchmarks('sp500,dax,sp500,cac40')).toEqual(['sp500', 'cac40'])
  })
  it('vide ou illisible : MSCI World', () => {
    expect(parseBenchmarks(null)).toEqual(DEFAULT_BENCHMARKS)
    expect(parseBenchmarks('dax')).toEqual(DEFAULT_BENCHMARKS)
  })
})

describe('alignBenchmark', () => {
  const series = [{ iso: '2026-01-31' }, { iso: '2026-02-28' }, { iso: '2026-03-31' }]

  it('dernier cours connu à chaque relevé (week-end compris), base au premier relevé', () => {
    const points = [
      ['2026-01-30', 100],
      ['2026-02-27', 110],
      ['2026-03-31', 99],
    ]
    const { values, startIso } = alignBenchmark(series, points)
    expect(startIso).toBe('2026-01-31')
    expect(values[0]).toBe(0)
    expect(values[1]).toBeCloseTo(0.1)
    expect(values[2]).toBeCloseTo(-0.01)
  })

  it('ETF plus récent que la période : part du premier relevé qui a un cours', () => {
    const { values, startIso } = alignBenchmark(series, [['2026-02-10', 50], ['2026-03-31', 55]])
    expect(startIso).toBe('2026-02-28')
    expect(values[0]).toBeNull()
    expect(values[1]).toBe(0)
    expect(values[2]).toBeCloseTo(0.1)
  })

  it('aucun cours : rien à tracer', () => {
    expect(alignBenchmark(series, [])).toEqual({ values: [null, null, null], startIso: '' })
  })
})
