import { describe, expect, it } from 'vitest'
import { currencyOption, currencyScales } from '../src/lib/charts/flowCurrency.js'

const series = [
  { code: 'EUR', color: '#000000', values: [100_000, 110_000, 130_000] },
  { code: 'THB', color: '#111111', values: [3_800_000, 4_400_000, 4_600_000] },
]

describe('Patrimoine par devise : une échelle par devise', () => {
  it('le premier mois est à la même hauteur dans toutes les devises, et tout tient dans les axes', () => {
    const scales = currencyScales(series)
    const heights = series.map((serie, i) => serie.values[0] / scales[i].max)
    expect(heights[0]).toBeCloseTo(heights[1])
    series.forEach((serie, i) => expect(Math.max(...serie.values)).toBeLessThanOrEqual(scales[i].max + 1e-6))
    // Premier axe sur un nombre rond : 100 000 × 1,3 (l'euro monte le plus) = 130 000 -> 150 000, graduations de 30 000
    expect(scales[0].max).toBe(150_000)
  })

  it('base : le premier montant positif ; une devise sans montant garde une échelle à elle', () => {
    const scales = currencyScales([{ values: [0, 50, 60] }, { values: [0, 0, 0] }])
    expect(scales[0].base).toBe(50)
    expect(scales[1]).toEqual({ base: 0, max: 1 })
  })

  it('un axe par devise, qui part de 0 ; seul celui de la devise principale est affiché', () => {
    const months = [{ key: '2026-01' }, { key: '2026-02' }, { key: '2026-03' }]
    const option = currencyOption(months, series, 'THB')
    expect(option.yAxis).toHaveLength(2)
    expect(option.yAxis.map((axis) => axis.min)).toEqual([0, 0])
    expect(option.yAxis.map((axis) => axis.show)).toEqual([false, true])
    expect(option.series.map((serie) => serie.yAxisIndex)).toEqual([0, 1])
    // L'axe affiché finit sur un nombre rond : 3 800 000 × 1,3 = 4 940 000 -> 5 000 000
    expect(option.yAxis[1].max).toBe(5_000_000)
    // Devise principale absente : la première
    expect(currencyOption(months, series, 'USD').yAxis.map((axis) => axis.show)).toEqual([true, false])
  })
})
