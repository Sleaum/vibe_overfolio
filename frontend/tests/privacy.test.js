import { afterEach, describe, expect, it } from 'vitest'
import { axisAmountFormatter, axisEuroFormatter, compactNumber, euro, formatAmount, money, percent } from '../src/lib/format.js'
import { MASK, privacyMode, setPrivacy, togglePrivacy } from '../src/lib/privacy.js'

afterEach(() => setPrivacy(false))

describe('bouton Privacy', () => {
  it('masque les montants et garde le symbole à sa place', () => {
    setPrivacy(true)
    expect(formatAmount(123456)).toBe(`${MASK} €`)
    expect(formatAmount(-500)).toBe(`${MASK} €`) // le signe disparaît aussi
    expect(money(1000, 'USD')).toContain(MASK)
    expect(money(1000, 'USD')).not.toMatch(/\d/)
  })

  it('masque les axes de montants, sauf le zéro', () => {
    setPrivacy(true)
    const axis = axisAmountFormatter(200000)
    expect(axis(150000)).toBe(MASK)
    expect(axis(0)).toBe('0')
    expect(compactNumber(150000)).toBe(MASK)
  })

  it('laisse les pourcentages et les données fictives de la page de présentation', () => {
    setPrivacy(true)
    expect(percent(0.234)).toBe('23,4 %')
    expect(euro(1234)).toMatch(/1\s?234/)
    expect(axisEuroFormatter(200000)(150000)).toMatch(/150/)
  })

  it('bascule et revient aux montants', () => {
    togglePrivacy()
    expect(privacyMode.value).toBe(true)
    togglePrivacy()
    expect(formatAmount(1234)).toMatch(/1\s?234/)
  })
})

describe('bouton Privacy et compte connecté', () => {
  it('suit le profil du compte connecté, et ignore celui du site pour un visiteur', async () => {
    const { privacySetting } = await import('../src/lib/privacy.js')
    await privacySetting.applyProfile({ privacy: true }, { authenticated: true })
    expect(privacyMode.value).toBe(true)
    await privacySetting.applyProfile({ privacy: false }, { authenticated: true })
    expect(privacyMode.value).toBe(false)
    setPrivacy(true)
    await privacySetting.applyProfile({ privacy: false }, { authenticated: false })
    expect(privacyMode.value).toBe(true) // visiteur : le navigateur décide
  })
})
