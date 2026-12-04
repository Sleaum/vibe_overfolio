import { afterEach, describe, expect, it, vi } from 'vitest'
import { getDemoTable, getTable, listDemoProfiles, setSheetScope, uploadExcel } from '../src/lib/api.js'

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

describe('feuilles de démo', () => {
  afterEach(() => vi.unstubAllGlobals())

  const urlOf = async (call) => {
    const fetch = vi.fn(async () => new Response('{}', { status: 200, headers: { 'Content-Type': 'application/json' } }))
    vi.stubGlobal('fetch', fetch)
    await call()
    return fetch.mock.calls[0][0]
  }

  it('même requête que getTable, sur la feuille du profil', async () => {
    expect(await urlOf(() => listDemoProfiles())).toBe('/api/demo/')
    expect(await urlOf(() => getDemoTable('young', 'portfolio'))).toBe('/api/demo/young/data/portfolio/')
    expect(await urlOf(() => getDemoTable('fire', 'history', 'USD', { projection: true }))).toBe(
      '/api/demo/fire/data/history/?currency=USD&projection=1',
    )
  })
})

describe('import d’un fichier Excel (mode 3)', () => {
  afterEach(() => {
    vi.unstubAllGlobals()
    setSheetScope('')
  })

  it('envoie le fichier en multipart, avec la configuration affichée et le jeton CSRF', async () => {
    const fetch = vi.fn(async () => new Response('{"config":{},"sync":{}}', { status: 200 }))
    vi.stubGlobal('fetch', fetch)
    vi.stubGlobal('document', { cookie: 'csrftoken=jeton' })
    setSheetScope('account')
    const file = new File(['PK'], 'patrimoine.xlsx')
    await uploadExcel(file)
    const [url, init] = fetch.mock.calls[0]
    expect(url).toBe('/api/sheet-config/excel/')
    expect(init.method).toBe('POST')
    expect(init.body.get('file').name).toBe('patrimoine.xlsx')
    expect(init.headers).toMatchObject({ 'X-Sheet-Scope': 'account', 'X-CSRFToken': 'jeton' })
    expect(init.headers['Content-Type']).toBeUndefined() // le navigateur pose celui du multipart
  })
})

describe('réponses qui renvoient vers la page de connexion', () => {
  afterEach(() => vi.unstubAllGlobals())

  const refusal = async (status, code, pathname = '/charts/flow', search = '?annee=2026') => {
    const assign = vi.fn()
    vi.stubGlobal('window', { location: { pathname, search, assign, reload: vi.fn() } })
    vi.stubGlobal('fetch', vi.fn(async () => new Response(JSON.stringify({ error: 'refusé', code }), { status })))
    await expect(getTable('history')).rejects.toMatchObject({ status, code })
    return assign
  }

  it('sans session (401), retourne à /newpage puis à la page en cours', async () => {
    expect(await refusal(401, 'login_required')).toHaveBeenCalledWith('/newpage?next=%2Fcharts%2Fflow%3Fannee%3D2026')
  })

  it('adresse non autorisée ou compte bloqué (403) : /newpage avec le message', async () => {
    expect(await refusal(403, 'email_not_allowed')).toHaveBeenCalledWith('/newpage?error=email_not_allowed')
    expect(await refusal(403, 'account_blocked')).toHaveBeenCalledWith('/newpage?error=account_blocked')
  })

  it('membre sur une page réservée (402) : /abonnement puis la page en cours', async () => {
    expect(await refusal(402, 'subscription_required')).toHaveBeenCalledWith('/abonnement?next=%2Fcharts%2Fflow%3Fannee%3D2026')
    expect(await refusal(402, 'subscription_required', '/abonnement', '')).not.toHaveBeenCalled()
  })

  it('rien ne bouge si on est déjà sur /newpage, ni pour une autre erreur', async () => {
    expect(await refusal(401, 'login_required', '/newpage', '')).not.toHaveBeenCalled()
    expect(await refusal(404, 'sheet_not_found')).not.toHaveBeenCalled()
  })
})
