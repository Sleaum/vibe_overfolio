import { describe, expect, it } from 'vitest'
import { collectDropped } from '../src/lib/aggregate.js'
import { buildChart } from '../src/lib/amounts.js'
import { ENVELOPE_CHARTS, SNAPSHOT_CHARTS } from '../src/lib/charts/index.js'
import { volatilityChart } from '../src/lib/charts/volatility.js'
import { userAllocation } from '../src/lib/models.js'
import { readPortfolio } from '../src/lib/simulation.js'
import { buildSnapshot } from '../src/lib/snapshot.js'
import { buildStrategy } from '../src/lib/strategy.js'
import { currentAmounts } from '../src/lib/target.js'
import { historyCleanTable, historyTable, portfolioCleanTable, portfolioTable } from './fixtures/index.js'

// Les données seules comptent : les fonctions de l'option ECharts sont laissées de côté
const same = (value) => JSON.stringify(value)
const outcome = (fn) => {
  try {
    return same(fn())
  } catch (error) {
    return `erreur : ${error.message}` // même message attendu des deux côtés (la fixture history n'a pas d'enveloppe)
  }
}
const TODAY = '2026-11-28'

describe('Snapshot, Envelopes et Volatility lisent les lignes propres (values=clean)', () => {
  it('tous leurs graphiques les demandent', () => {
    const specs = [...ENVELOPE_CHARTS, ...SNAPSHOT_CHARTS, volatilityChart(1), volatilityChart(12)]
    expect(specs.every((spec) => spec.values === 'clean')).toBe(true)
  })

  it('Snapshot : même page avec les cellules de la feuille ou les lignes propres', () => {
    for (const mode of ['gross', 'net']) {
      const clean = collectDropped(() => buildSnapshot(portfolioCleanTable(), historyCleanTable(), TODAY, mode))
      const raw = collectDropped(() => buildSnapshot(portfolioTable(), historyTable(), TODAY, mode))
      expect(same(clean), mode).toBe(same(raw))
    }
  })

  it('Envelopes : mêmes graphiques', () => {
    for (const spec of ENVELOPE_CHARTS) {
      const [clean, raw] = spec.table === 'portfolio' ? [portfolioCleanTable(), portfolioTable()] : [historyCleanTable(), historyTable()]
      expect(outcome(() => buildChart(spec, clean)), spec.slug).toBe(outcome(() => buildChart(spec, raw)))
    }
  })

  it('Snapshot cite les colonnes sous le nom de la feuille', () => {
    const portfolio = portfolioCleanTable()
    portfolio.sheet_names = { ...portfolio.sheet_names, Envelope: 'Enveloppe', 'Sub Asset': 'Sous-type' }
    const model = buildSnapshot(portfolio, null, TODAY)
    expect(model.usedColumns.join(' ; ')).toContain('Enveloppe')
    expect(model.usedColumns.join(' ; ')).toContain('Sous-type')
    expect(model.usedColumns.join(' ; ')).not.toContain('Envelope')
  })
})

describe('Strategy, Simulation, Models et Target lisent les lignes propres (values=clean)', () => {
  it('même résultat avec les cellules de la feuille ou les lignes propres', () => {
    const both = (fn) => [outcome(() => fn(portfolioCleanTable())), outcome(() => fn(portfolioTable()))]
    for (const [name, fn] of Object.entries({
      strategy: (portfolio) => collectDropped(() => buildStrategy(portfolio, null, 'all')),
      simulation: (portfolio) => readPortfolio(portfolio),
      models: (portfolio) => collectDropped(() => userAllocation(portfolio, 'net')),
      target: (portfolio) => currentAmounts(portfolio, 'classes', 'gross'),
    })) {
      const [clean, raw] = both(fn)
      expect(clean, name).toBe(raw)
    }
  })
})
