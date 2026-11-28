import { afterEach, describe, expect, it, vi } from 'vitest'
import { getTable } from '../src/lib/api.js'

describe('getTable', () => {
  afterEach(() => vi.unstubAllGlobals())

  const urlOf = async (...args) => {
    const fetch = vi.fn(async () => new Response('{}', { status: 200, headers: { 'Content-Type': 'application/json' } }))
    vi.stubGlobal('fetch', fetch)
    await getTable(...args)
    return fetch.mock.calls[0][0]
  }

  it('demande les lignes lues par le serveur sans paramètre (réponse par défaut)', async () => {
    expect(await urlOf('portfolio')).toBe('/api/data/portfolio/')
    expect(await urlOf('history', 'THB', { projection: true })).toBe('/api/data/history/?currency=THB&projection=1')
  })

  it('la page GoogleSheet demande les cellules de la feuille', async () => {
    expect(await urlOf('budget', '', { raw: true })).toBe('/api/data/budget/?values=raw')
  })
})
