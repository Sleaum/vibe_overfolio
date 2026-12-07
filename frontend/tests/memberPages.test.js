// @vitest-environment happy-dom
// Contrat des droits, côté site : un compte connecté sans abonnement (membre) ouvre les pages qui lui sont ouvertes
// (rubrique GoogleSheet, abonnement), en entier, avec l'en-tête, le menu et le pied de page. Chaque requête envoyée au
// serveur doit être une route « member » de backend/core/member_routes.json, que le serveur ouvre aux membres
// (backend/core/tests_member_routes.py). Sinon le serveur répondrait 402 et le site enverrait le membre sur la page
// d'abonnement (c'est arrivé : #164, corrigé par #168).
// Le fichier JSON est dans backend/ : hors du contexte de l'image Docker du frontend, le test y est sauté.
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest'

// Chemin en texte : happy-dom remplace la classe URL, que fs ne reconnaît plus
const ROUTES_FILE = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../backend/core/member_routes.json')
const hasRoutes = fs.existsSync(ROUTES_FILE)
const ROUTES = hasRoutes ? JSON.parse(fs.readFileSync(ROUTES_FILE, 'utf8')) : { member: [] }

/** Vrai si `method url` est une route « member » (segments <x> quelconques, paramètres `query` exigés). */
export function isMemberRoute(method, url) {
  const parsed = new URL(url, 'http://site.test')
  return ROUTES.member.some((route) => {
    if (route.method !== method) return false
    const pattern = new RegExp(`^${route.path.replace(/<[^>]+>/g, '[^/]+')}$`)
    if (!pattern.test(parsed.pathname)) return false
    return Object.entries(route.query ?? {}).every(([key, value]) => parsed.searchParams.get(key) === value)
  })
}

// Réponses du faux serveur : de quoi afficher les pages d'un membre (une feuille par lien, un onglet en base)
const PORTFOLIO = { name: 'portfolio', columns: ['Date', 'Asset', 'Assets Master Currency'], rows: [{ Date: '2026-12-01', Asset: 'crypto', 'Assets Master Currency': 1000 }], row_count: 1, synced_at: '2026-12-01T10:00:00Z' }
const CONFIG = {
  scope: 'account', source: 'page', mode: 'public_link', method: '', updated_at: '2026-12-01T09:00:00Z',
  values: { sheet_id: 'abc', doc_name: 'Feuille', sync_tabs: 'portfolio' },
  google: { available: true, signed_in: true, authorized: false, email: 'membre@example.com' }, excel: null,
  env: { values: { sheet_id: '', doc_name: '', sync_tabs: '' } },
}
function reply(method, url) {
  const path = new URL(url, 'http://site.test').pathname
  if (path === '/api/auth/me/') return { authenticated: true, configured: true, level: 'member', owner: false, user: { email: 'membre@example.com', name: 'Membre', picture: '' }, subscription: null, trial_days: 7, billing: true }
  if (path === '/api/profile/') return {}
  if (path === '/api/fx/currencies/') return { currencies: [{ code: 'EUR', rate: 1 }], date: '2026-12-01' }
  if (path === '/api/sheet-config/') return CONFIG
  if (path === '/api/data/') return [{ name: 'portfolio', row_count: 1, synced_at: '2026-12-01T10:00:00Z', current: true }]
  if (path === '/api/data/portfolio/') return PORTFOLIO
  if (path === '/api/demo/') return { profiles: [] }
  if (path === '/api/data/history-copy/') return { rows: 2, columns: 5, source_range: 'portfolio!B2:F3', target_row: 40, dates: ['2026-12-01'], duplicates: 0, mismatches: [] }
  return null
}

const requests = []

beforeAll(() => {
  vi.stubGlobal('fetch', async (input, init = {}) => {
    const url = typeof input === 'string' ? input : input.url
    const method = (init.method ?? 'GET').toUpperCase()
    requests.push({ method, url })
    const body = reply(method, url)
    return new Response(JSON.stringify(body ?? { code: 'not_found', error: 'absent du faux serveur' }), {
      status: body ? 200 : 404,
      headers: { 'Content-Type': 'application/json' },
    })
  })
  window.scrollTo = () => {}
  window.matchMedia ??= () => ({ matches: false, addEventListener() {}, removeEventListener() {} })
})
afterAll(() => vi.unstubAllGlobals())

const settle = async () => {
  for (let i = 0; i < 20; i += 1) await new Promise((resolve) => setTimeout(resolve, 10))
}

describe.skipIf(!hasRoutes)('pages ouvertes aux membres : rien qui demande un abonnement', () => {
  it('le contrat reconnaît ses routes', () => {
    expect(isMemberRoute('GET', '/api/data/portfolio/?values=raw')).toBe(true)
    expect(isMemberRoute('GET', '/api/data/portfolio/')).toBe(false) // lecture réservée aux abonnés
    expect(isMemberRoute('GET', '/api/demo/patrimoine/data/history/')).toBe(true)
  })

  it('GoogleSheet (Connection, Tutorial, Demo) et abonnement : seulement des routes ouvertes aux membres', async () => {
    const { mount } = await import('@vue/test-utils')
    const { default: App } = await import('../src/App.vue')
    const { default: router } = await import('../src/router/index.ts')
    const { i18n } = await import('../src/i18n/index.js')
    const { startSession } = await import('../src/lib/profile.js')

    document.body.innerHTML = '<div id="app"></div>'
    const wrapper = mount(App, { global: { plugins: [router, i18n], stubs: { 'v-chart': true } }, attachTo: '#app' })
    startSession()
    const visited = []
    for (const path of ['/googlesheet', '/googlesheet/tutorial', '/googlesheet/monthly-copy', '/googlesheet/demo', '/abonnement']) {
      await router.push(path)
      await settle()
      visited.push(router.currentRoute.value.path)
    }
    wrapper.unmount()

    expect(visited).toEqual(['/googlesheet', '/googlesheet/tutorial', '/googlesheet/monthly-copy', '/googlesheet/demo', '/abonnement']) // pas de renvoi
    expect(requests.length).toBeGreaterThan(5)
    const refused = requests.filter(({ method, url }) => !isMemberRoute(method, url))
    expect(refused, 'routes réservées appelées par une page ouverte aux membres').toEqual([])
    // La page Connection a bien lu ce dont elle a besoin
    expect(requests.some(({ url }) => url.includes('/api/data/portfolio/?values=raw'))).toBe(true)
    // La page Monthly copy a lu l'aperçu de la copie
    expect(requests.some(({ url }) => url.includes('/api/data/history-copy/'))).toBe(true)
  }, 20_000)
})
