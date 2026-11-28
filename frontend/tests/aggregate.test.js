import { describe, expect, it } from 'vitest'
import { DataError, collectDropped, findColumn, requireColumns, splitBy, toNumber } from '../src/lib/aggregate.js'
import { portfolioCleanTable } from './fixtures/index.js'

// La lecture des montants et des noms de la feuille est faite et testée côté serveur (googlesheet/tests_schema.py)
describe('toNumber', () => {
  it('garde un montant lu par le serveur', () => {
    expect(toNumber(12.5)).toBe(12.5)
    expect(toNumber(-2500)).toBe(-2500)
  })

  it.each([[null], [undefined], [Number.NaN], [Number.POSITIVE_INFINITY], ['12,5'], [true], [{}]])('%j -> 0', (value) => {
    expect(toNumber(value)).toBe(0)
  })
})

describe('findColumn', () => {
  const columns = ['Date', 'Assets Master Currency', 'Sub Asset', 'Envelope']

  it('cherche le nom canonique, celui que le serveur donne à la colonne', () => {
    expect(findColumn(columns, ['Envelope'])).toBe('Envelope')
    expect(findColumn(columns, ['Account', 'Sub Asset'])).toBe('Sub Asset')
  })

  it('renvoie null si rien ne correspond, ou sans colonnes', () => {
    expect(findColumn(columns, ['Broker'])).toBeNull()
    expect(findColumn(columns, ['envelope'])).toBeNull()
    expect(findColumn(undefined, ['Date'])).toBeNull()
  })
})

describe('requireColumns', () => {
  it('renvoie le vrai nom de chaque colonne demandée', () => {
    expect(requireColumns(portfolioCleanTable(), { asset: ['Asset'], value: ['Assets Master Currency'] })).toEqual({
      asset: 'Asset',
      value: 'Assets Master Currency',
    })
  })

  it('lève une DataError lisible qui nomme la table, les colonnes manquantes et celles disponibles', () => {
    const table = { name: 'budget', columns: ['Source', 'Valeur'], rows: [] }
    let error
    try {
      requireColumns(table, { source: ['Source'], target: ['Destination', 'Target'], date: ['Date'] })
    } catch (caught) {
      error = caught
    }
    expect(error).toBeInstanceOf(DataError)
    expect(error.message).toBe(
      'Colonne(s) introuvable(s) dans la table « budget » : Destination, Date. Colonnes disponibles : Source, Valeur.',
    )
  })
})

describe('splitBy et collectDropped', () => {
  it('additionne par libellé sans tenir compte de la casse, écarte et relève les groupes négatifs', () => {
    const rows = [
      { type: 'Crypto', value: 10 },
      { type: 'crypto', value: 5 },
      { type: 'loan', value: -20 },
      { type: 'loan', value: 4 },
      { type: '', value: 3 },
    ]
    const [{ entries, total }, dropped] = collectDropped(() => splitBy(rows, 'type', 'value'))
    expect(entries).toEqual([
      { name: 'Crypto', value: 15 },
      { name: 'Non renseigné', value: 3 },
    ])
    expect(total).toBe(18)
    expect(dropped).toEqual(['loan'])
  })
})
