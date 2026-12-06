import { describe, expect, it } from 'vitest'
import { connectionSteps } from '../src/lib/connectionSteps.js'

const TABS = ['portfolio', 'history']
const config = (extra = {}) => ({ mode: 'public_link', values: { sheet_id: 'abc', doc_name: 'overfolio' }, updated_at: '2026-12-06T10:00:00Z', ...extra })
const synced = (at) => TABS.map((name) => ({ name, row_count: 10, synced_at: at }))
const statuses = (model) => model.steps.map((step) => step.status)

describe('suivi des étapes de la connexion', () => {
  it('rien d’enregistré : le mode est choisi par défaut, la feuille est l’étape en cours', () => {
    const model = connectionSteps({ config: { mode: 'none', values: {} }, method: 'public_link', tabs: TABS, tables: [] })
    expect(statuses(model)).toEqual(['done', 'current', 'todo', 'todo'])
    expect(model.done).toBe(1)
  })

  it('feuille enregistrée, onglets jamais lus : actualisation en cours', () => {
    const model = connectionSteps({ config: config(), method: 'public_link', tabs: TABS, tables: [] })
    expect(statuses(model)).toEqual(['done', 'done', 'done', 'current'])
    expect(model.steps[1].info.name).toBe('overfolio')
  })

  it('tous les onglets lus après le dernier réglage : tout est fait', () => {
    const model = connectionSteps({ config: config(), method: 'public_link', tabs: TABS, tables: synced('2026-12-06T10:05:00Z') })
    expect(model.done).toBe(4)
    expect(model.steps[3].info).toMatchObject({ count: 2, date: '2026-12-06T10:05:00Z' })
  })

  it('réglages changés après la lecture (autre feuille, autres onglets) : actualiser de nouveau', () => {
    const model = connectionSteps({ config: config({ updated_at: '2026-12-06T11:00:00Z' }), method: 'public_link', tabs: TABS, tables: synced('2026-12-06T10:05:00Z') })
    expect(statuses(model)[3]).toBe('current')
  })

  it('un onglet de la liste pas encore en base : actualisation à faire', () => {
    const model = connectionSteps({ config: config(), method: 'public_link', tabs: [...TABS, 'budget'], tables: synced('2026-12-06T10:05:00Z') })
    expect(statuses(model)[3]).toBe('current')
  })

  it('autre mode choisi que celui enregistré : la feuille ou le fichier est à refaire, et la suite attend', () => {
    const model = connectionSteps({ config: config(), method: 'excel', tabs: TABS, tables: synced('2026-12-06T10:05:00Z') })
    expect(statuses(model)).toEqual(['done', 'current', 'todo', 'todo'])
    expect(model.method).toBe('excel')
  })

  it('fichier Excel importé : son nom', () => {
    const model = connectionSteps({ config: { mode: 'excel', values: { doc_name: 'x.xlsx' }, excel: { name: 'overfolio.xlsx' } }, method: 'excel', tabs: TABS, tables: [] })
    expect(model.steps[1]).toMatchObject({ status: 'done', info: { name: 'overfolio.xlsx', method: 'excel' } })
  })
})
