import { describe, expect, it } from 'vitest'
import fr from '../src/i18n/fr.json'
import en from '../src/i18n/en.json'
import th from '../src/i18n/th.json'
import { MENU_NAMES } from '../src/i18n/menu.js'
import { COLUMNS, TUTORIAL_TABS, explainedColumns } from '../src/lib/sheetTutorial.js'

const LANGUAGES = { fr, en, th }

describe('Tutorial de la rubrique GoogleSheet', () => {
  it('présente les onglets lus par le site, portfolio en premier et seul indispensable', () => {
    expect(TUTORIAL_TABS.map((tab) => tab.name)).toEqual(['portfolio', 'history', 'inout', 'budget', 'stock'])
    expect(TUTORIAL_TABS.filter((tab) => tab.required).map((tab) => tab.name)).toEqual(['portfolio'])
  })

  it('chaque colonne citée est connue, chaque exemple a une valeur par colonne', () => {
    for (const tab of TUTORIAL_TABS) {
      for (const key of [...tab.essential, ...tab.optional, ...tab.example.columns]) expect(COLUMNS[key], `${tab.name}.${key}`).toBeTruthy()
      for (const row of tab.example.rows) expect(row).toHaveLength(tab.example.columns.length)
      for (const key of tab.essential) expect(tab.example.columns, `${tab.name} : ${key} dans l'exemple`).toContain(key)
    }
  })

  it('renvoie à des menus qui existent', () => {
    for (const tab of TUTORIAL_TABS) for (const page of tab.pages) expect(MENU_NAMES[page], page).toBeTruthy()
  })

  it('explique chaque onglet et chaque colonne dans les trois langues', () => {
    for (const [code, messages] of Object.entries(LANGUAGES)) {
      for (const tab of TUTORIAL_TABS) {
        expect(messages.sheetTutorial.tabs[tab.name], `${code} : ${tab.name}`).toBeTruthy()
        for (const key of explainedColumns(tab)) expect(messages.sheetTutorial.columns[key], `${code} : ${key}`).toBeTruthy()
      }
    }
  })

  it('history renvoie aux explications de portfolio au lieu de les répéter', () => {
    const history = TUTORIAL_TABS.find((tab) => tab.name === 'history')
    expect(explainedColumns(history)).toEqual([])
    expect(TUTORIAL_TABS.find((tab) => tab.name === history.sameAs)).toBeTruthy()
  })
})
