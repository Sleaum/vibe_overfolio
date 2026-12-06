import { describe, expect, it } from 'vitest'
import { LAST_YEAR, RETURNS, YEARS } from '../src/lib/backtestData.js'
import { modelClasses, testable } from '../src/lib/backtest.js'
import { CLASSES, MODELS } from '../src/lib/models.js'
import {
  CLASS_STRESS,
  CUSTOM_MAX,
  CUSTOM_MIN,
  EPISODES,
  EPISODE_SHOCKS,
  STRESS_SERIES,
  applyShock,
  benchmarkShock,
  classShock,
  customFrom,
  customValue,
  proratedReturn,
  runEpisodes,
} from '../src/lib/stress.js'

const at = (series, year) => RETURNS[series][year - YEARS[0]]

describe('crises : dates et baisses du S&P 500', () => {
  // Baisses publiées dans les tables de Yardeni Research (S&P 500, cours de clôture), en %
  const PUBLISHED = { crash1929: -86.2, oil1973: -48.2, dotcom2000: -49.1, gfc2008: -56.8, covid2020: -33.9, inflation2022: -25.4 }

  it('chaque crise retrouve la baisse publiée, à 0,05 point près', () => {
    expect(EPISODES.map((episode) => episode.key)).toEqual(Object.keys(PUBLISHED))
    for (const episode of EPISODES) {
      expect(EPISODE_SHOCKS[episode.key].stocks * 100, episode.key).toBeCloseTo(PUBLISHED[episode.key], 1)
    }
  })

  it('dates valides, dans l’ordre, et couvertes par les rendements annuels', () => {
    let previous = ''
    for (const episode of EPISODES) {
      expect(episode.from < episode.to, episode.key).toBe(true)
      expect(episode.from > previous, episode.key).toBe(true)
      expect(Number(episode.from.slice(0, 4))).toBeGreaterThanOrEqual(YEARS[0])
      expect(Number(episode.to.slice(0, 4))).toBeLessThanOrEqual(LAST_YEAR)
      expect(Number.isNaN(Date.parse(episode.from)) || Number.isNaN(Date.parse(episode.to))).toBe(false)
      previous = episode.to
    }
  })

  it('chaque crise a un choc pour chaque série', () => {
    for (const episode of EPISODES) {
      for (const series of STRESS_SERIES) expect(Number.isFinite(EPISODE_SHOCKS[episode.key][series]), `${episode.key} ${series}`).toBe(true)
    }
  })
})

describe('autres séries : rendement annuel réparti sur la période', () => {
  it('année entière : son rendement exact', () => {
    expect(proratedReturn('bonds', '2008-01-01', '2009-01-01')).toBeCloseTo(at('bonds', 2008), 12)
    expect(proratedReturn('gold', '2001-01-01', '2003-01-01')).toBeCloseTo((1 + at('gold', 2001)) * (1 + at('gold', 2002)) - 1, 12)
  })

  it('moitié d’année : à rythme constant, (1 + r) ^ part des jours', () => {
    const days = 181 / 365 // 1er janvier -> 1er juillet 2022 (2022 n'est pas bissextile)
    expect(proratedReturn('bonds', '2022-01-01', '2022-07-01')).toBeCloseTo((1 + at('bonds', 2022)) ** days - 1, 12)
  })

  it('à cheval sur deux années : produit des deux parts ; période vide : 0', () => {
    const r = proratedReturn('bills', '2007-10-09', '2009-03-09')
    const expected = (1 + at('bills', 2007)) ** (84 / 365) * (1 + at('bills', 2008)) * (1 + at('bills', 2009)) ** (67 / 365) - 1
    expect(r).toBeCloseTo(expected, 12)
    expect(proratedReturn('bills', '2020-03-23', '2020-03-23')).toBe(0)
  })
})

describe('classes d’actifs', () => {
  it('chaque classe des modèles a une série de choc ; les petites capitalisations suivent les actions', () => {
    for (const cls of Object.keys(CLASSES)) if (cls !== 'crypto') expect(STRESS_SERIES, cls).toContain(CLASS_STRESS[cls].series)
    expect(CLASS_STRESS.smallValue).toEqual({ series: 'stocks', proxy: true })
    expect(CLASS_STRESS.equity).toEqual({ series: 'stocks', proxy: false })
    expect(classShock('emerging', 'gfc2008')).toBe(EPISODE_SHOCKS.gfc2008.stocks)
    expect(classShock('cash', 'covid2020')).toBe(EPISODE_SHOCKS.covid2020.bills)
  })
})

describe('effet sur un portefeuille', () => {
  const sixtyForty = testable(modelClasses(MODELS.find((model) => model.key === 'sixtyForty')))

  it('60/40 : 0,6 × actions + 0,4 × obligations, comme le repère', () => {
    for (const episode of EPISODES) {
      const result = applyShock(sixtyForty, (cls) => classShock(cls, episode.key))
      expect(result.total, episode.key).toBeCloseTo(benchmarkShock('sixtyForty', episode.key), 12)
    }
    expect(benchmarkShock('stocks', 'covid2020')).toBe(EPISODE_SHOCKS.covid2020.stocks)
  })

  it('montants : montant testé × effet, ligne par ligne et au total', () => {
    const tested = testable({ equity: 50, bondsMid: 30, gold: 20 })
    const result = applyShock(tested, (cls) => ({ equity: -0.5, bondsMid: 0.1, gold: 0.2 })[cls], 100_000)
    expect(result.total).toBeCloseTo(0.5 * -0.5 + 0.3 * 0.1 + 0.2 * 0.2, 12)
    expect(result.amount).toBeCloseTo(-18_000, 6)
    expect(result.rows.find((row) => row.cls === 'equity')).toMatchObject({ share: 0.5, shock: -0.5, effect: -0.25, amount: -25_000 })
    expect(result.rows.reduce((sum, row) => sum + row.amount, 0)).toBeCloseTo(result.amount, 6)
  })

  it('sans montant (pas de feuille) : pertes en % seulement', () => {
    const result = applyShock(testable({ equity: 100 }), () => -0.3)
    expect(result.amount).toBeNull()
    expect(result.rows[0].amount).toBeNull()
  })

  it('part sans historique écartée : le reste est testé comme un tout', () => {
    const tested = testable({ equity: 45, cash: 45, other: 10 })
    expect(tested.excluded).toBeCloseTo(0.1, 12)
    const [gfc] = runEpisodes(tested).filter((run) => run.key === 'gfc2008')
    expect(gfc.total).toBeCloseTo(0.5 * EPISODE_SHOCKS.gfc2008.stocks + 0.5 * EPISODE_SHOCKS.gfc2008.bills, 12)
  })

  it('une ligne par crise, dans l’ordre', () => {
    expect(runEpisodes(sixtyForty).map((run) => run.key)).toEqual(EPISODES.map((episode) => episode.key))
  })
})

describe('choc sur mesure', () => {
  it('départ : le choc d’une crise en % entiers, pour chaque classe', () => {
    const start = customFrom('gfc2008')
    expect(Object.keys(start)).toEqual(Object.keys(CLASSES).filter((cls) => cls !== 'crypto'))
    expect(start.equity).toBe(Math.round(EPISODE_SHOCKS.gfc2008.stocks * 100))
    expect(start.bondsMid).toBe(Math.round(EPISODE_SHOCKS.gfc2008.bonds * 100))
  })

  it('valeur bornée ; case vide ou illisible : valeur de repli', () => {
    expect(customValue({ equity: -250 }, 'equity', 0)).toBe(CUSTOM_MIN)
    expect(customValue({ equity: 999 }, 'equity', 0)).toBe(CUSTOM_MAX)
    expect(customValue({ equity: -35 }, 'equity', 0)).toBe(-35)
    expect(customValue({ equity: '' }, 'equity', 7)).toBe(7)
    expect(customValue({ equity: 'abc' }, 'equity', 7)).toBe(7)
    expect(customValue({}, 'gold', 3)).toBe(3)
  })
})
