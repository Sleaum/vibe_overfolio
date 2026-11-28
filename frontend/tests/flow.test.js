import { describe, expect, it } from 'vitest'
import { DataError, columnNames, requireColumns } from '../src/lib/aggregate.js'
import { amountTable, buildChart } from '../src/lib/amounts.js'
import { FLOW_CHARTS } from '../src/lib/charts/index.js'
import { currencyColumn } from '../src/lib/charts/flowData.js'
import { historyCleanTable, historyTable, inoutCleanTable } from './fixtures/index.js'

const chart = (slug) => FLOW_CHARTS.find((spec) => spec.slug === slug)

describe('Flow lit les lignes propres (values=clean)', () => {
  it('tous les graphiques de Flow les demandent', () => {
    expect(FLOW_CHARTS.every((spec) => spec.values === 'clean')).toBe(true)
  })

  it('les messages citent les colonnes sous le nom de la feuille', () => {
    const inout = inoutCleanTable()
    expect(columnNames(inout)).toEqual(['date', 'in', 'out', 'tax'])
    expect(() => requireColumns(inout, { value: ['Valeur'] })).toThrow(DataError)
    expect(() => requireColumns(inout, { value: ['Valeur'] })).toThrow(/date, in, out, tax/)
  })

  it('colonne de devise : le code, seulement pour une colonne de montants', () => {
    const table = { columns: ['Date', 'USD', 'Note'], types: { Date: 'date', USD: 'amount' } }
    expect(currencyColumn(table, 'USD')).toBe('USD')
    expect(currencyColumn(table, 'CHF')).toBeNull()
    expect(currencyColumn({ columns: ['EUR'] }, 'EUR')).toBeNull() // table non lue par le serveur
  })

  it('même résultat avec les cellules de la feuille ou les lignes propres', () => {
    for (const slug of ['monthly-allocation', 'assets-over-time', 'monthly-change', 'wealth-trend']) {
      const same = (model) => JSON.stringify(model) // fonctions de l'option exclues : seules les données comptent
      expect(same(buildChart(chart(slug), historyCleanTable())), slug).toBe(same(buildChart(chart(slug), historyTable())))
    }
  })

  it('entrées, sorties et impôts : colonnes In, Out, Tax', () => {
    const model = buildChart(chart('inflows-outflows'), inoutCleanTable())
    expect(model.table.columns).toHaveLength(5)
    const text = (row) => row.join(' | ').replace(/\s/g, ' ') // espaces fines des nombres
    expect(text(model.table.rows.at(-2))).toBe('août 2026 | 4 000 € | 2 500 € | 300 € | 1 200 €')
    expect(text(model.table.rows.at(-1))).toBe('Total | 21 200 € | 7 800 € | 700 € | 12 700 €')
  })
})

describe('Colonnes de devise lues par le serveur', () => {
  it('Brut / Net suit la colonne choisie par le serveur (« Assets USD », renommée USD), pas « Total USD »', () => {
    const table = {
      name: 'portfolio',
      columns: ['Instrument', 'Total USD', 'USD', 'Assets Master Currency'],
      types: { Instrument: 'text', USD: 'amount', 'Assets Master Currency': 'amount' },
      sheet_names: { Instrument: 'Instrument', 'Total USD': 'Total USD', USD: 'Assets USD', 'Assets Master Currency': 'Assets Master Currency' },
      rows: [{ Instrument: 'Prêt', 'Total USD': '-50', USD: -100, 'Assets Master Currency': 0 }],
    }
    const gross = amountTable(table, 'gross')
    expect(gross.rows[0].USD).toBe(0)
    expect(gross.rows[0]['Total USD']).toBe('-50')
  })
})
