// Rubrique Resources (lib/resources.js) : données cohérentes, descriptions dans les trois langues, sections et filtres.
import { describe, expect, it } from 'vitest'
import fr from '../src/i18n/fr.json'
import en from '../src/i18n/en.json'
import th from '../src/i18n/th.json'
import { MENU_NAMES } from '../src/i18n/menu.js'
import {
  RESOURCES,
  RESOURCE_ASSETS,
  RESOURCE_FORMATS,
  RESOURCE_GROUPS,
  RESOURCE_LANGS,
  RESOURCE_LEVELS,
  assetForPath,
  resourcesFor,
  sectionsFor,
} from '../src/lib/resources.js'

const ASSET_KEYS = RESOURCE_ASSETS.map((asset) => asset.key)
const LANGUAGES = { fr, en, th }

describe('données des ressources', () => {
  it('identifiants uniques', () => {
    const ids = RESOURCES.map((r) => r.id)
    expect(new Set(ids).size).toBe(ids.length)
  })

  it('actifs, format, niveau, langue et sous-partie connus', () => {
    for (const r of RESOURCES) {
      expect(r.assets.length, r.id).toBeGreaterThan(0)
      for (const asset of r.assets) expect(ASSET_KEYS, r.id).toContain(asset)
      expect(RESOURCE_FORMATS, r.id).toContain(r.format)
      expect(RESOURCE_LANGS, r.id).toContain(r.lang)
      if (r.level) expect(RESOURCE_LEVELS, r.id).toContain(r.level)
      if (r.group) expect(RESOURCE_GROUPS, r.id).toContain(r.group)
    }
  })

  it('liens en https, sans paramètre de suivi ni d’affiliation', () => {
    for (const r of RESOURCES) {
      const url = new URL(r.url)
      expect(url.protocol, r.id).toBe('https:')
      for (const name of url.searchParams.keys()) expect(name, r.id).not.toMatch(/^(utm_|ref|aff|affiliate|tag)$|^utm_/)
    }
  })

  it('livres : fiche Open Library', () => {
    for (const r of RESOURCES.filter((item) => item.format === 'book')) {
      expect(r.url, r.id).toMatch(/^https:\/\/openlibrary\.org\/search\?q=/)
    }
  })

  it('chaque actif du menu a au moins une ressource et un nom de menu en anglais', () => {
    for (const asset of RESOURCE_ASSETS) {
      expect(resourcesFor(asset.key).length, asset.key).toBeGreaterThan(0)
      expect(asset.title, asset.key).toBe(MENU_NAMES[`res_${asset.key}`])
      expect(asset.title, asset.key).toBeTruthy()
    }
  })
})

describe('traductions', () => {
  for (const [code, messages] of Object.entries(LANGUAGES)) {
    it(`${code} : description de chaque ressource, titre et présentation de chaque actif, libellés`, () => {
      const res = messages.resources
      for (const r of RESOURCES) expect(res.items[r.id], `${code} ${r.id}`).toBeTruthy()
      for (const key of ASSET_KEYS) {
        expect(res.assets[key]?.title, `${code} ${key}`).toBeTruthy()
        expect(res.assets[key]?.intro, `${code} ${key}`).toBeTruthy()
      }
      for (const key of RESOURCE_FORMATS) expect(res.formats[key], `${code} ${key}`).toBeTruthy()
      for (const key of RESOURCE_LEVELS) expect(res.levels[key], `${code} ${key}`).toBeTruthy()
      for (const key of RESOURCE_LANGS) expect(res.langs[key], `${code} ${key}`).toBeTruthy()
      for (const key of RESOURCE_GROUPS) expect(res.groups[key], `${code} ${key}`).toBeTruthy()
    })
  }

  it('aucune description en trop', () => {
    const ids = new Set(RESOURCES.map((r) => r.id))
    for (const messages of Object.values(LANGUAGES)) {
      for (const id of Object.keys(messages.resources.items)) expect(ids.has(id), id).toBe(true)
    }
  })
})

describe('sections et filtres', () => {
  it('sections dans l’ordre des formats, sans section vide', () => {
    const sections = sectionsFor('bitcoin')
    const formats = sections.map((s) => s.format)
    expect(formats).toEqual(RESOURCE_FORMATS.filter((f) => formats.includes(f)))
    for (const s of sections) expect(s.items.length).toBeGreaterThan(0)
  })

  it('Alternatives : objets de collection, puis droits d’auteur', () => {
    const groups = sectionsFor('alternatives').map((s) => s.group)
    expect(groups[0]).toBe('collectibles')
    expect(groups.at(-1)).toBe('royalties')
  })

  it('filtres par format, niveau et langue', () => {
    expect(resourcesFor('bitcoin', { format: 'book' }).every((r) => r.format === 'book')).toBe(true)
    expect(resourcesFor('general', { level: 'beginner' }).every((r) => r.level === 'beginner')).toBe(true)
    expect(resourcesFor('general', { lang: 'fr' }).every((r) => r.lang === 'fr')).toBe(true)
    expect(sectionsFor('derivatives', { format: 'software' })).toEqual([])
  })

  it('adresses des pages', () => {
    expect(assetForPath('/resources')?.key).toBe('general')
    expect(assetForPath('/resources/real-estate')?.key).toBe('realEstate')
    expect(assetForPath('/resources/inconnu')).toBeNull()
  })
})
