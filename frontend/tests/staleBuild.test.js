import { describe, expect, it } from 'vitest'
import { isStaleBuildError, reloadOnce } from '../src/lib/staleBuild.js'

const memory = () => {
  const values = new Map()
  return { getItem: (key) => values.get(key) ?? null, setItem: (key, value) => values.set(key, value) }
}

describe('onglet ouvert pendant une mise en ligne', () => {
  it('reconnaît les fichiers du build disparus, pas les autres erreurs', () => {
    expect(isStaleBuildError(new TypeError('Failed to fetch dynamically imported module: https://x/assets/A-1.js'))).toBe(true)
    expect(isStaleBuildError(new TypeError('Importing a module script failed.'))).toBe(true) // Safari
    expect(isStaleBuildError(new Error('error loading dynamically imported module'))).toBe(true) // Firefox
    expect(isStaleBuildError(new Error('Network request failed'))).toBe(false)
    expect(isStaleBuildError(undefined)).toBe(false)
  })

  it('recharge sur la page demandée, une seule fois en 10 secondes', () => {
    const storage = memory()
    const visits = []
    const go = (url) => visits.push(url ?? 'reload')
    expect(reloadOnce('/charts/flow', { storage, now: 1_000, go })).toBe(true)
    expect(reloadOnce('/charts/flow', { storage, now: 5_000, go })).toBe(false) // pas de boucle
    expect(reloadOnce(undefined, { storage, now: 12_000, go })).toBe(true)
    expect(visits).toEqual(['/charts/flow', 'reload'])
  })

  it('stockage indisponible : recharge quand même', () => {
    const broken = { getItem: () => { throw new Error('refusé') }, setItem: () => { throw new Error('refusé') } }
    const visits = []
    expect(reloadOnce('/models', { storage: broken, now: 1, go: (url) => visits.push(url) })).toBe(true)
    expect(visits).toEqual(['/models'])
  })
})
