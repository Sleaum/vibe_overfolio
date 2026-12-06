import { afterEach, describe, expect, it } from 'vitest'
import { locale, localeReady } from '../src/i18n/index.js'
import { languageSetting, setLanguage } from '../src/lib/language.js'

afterEach(async () => {
  await languageSetting.applyProfile({ language: 'fr' }, { authenticated: true })
  await localeReady()
})

describe('langue du menu du compte', () => {
  it('suit le profil du compte connecté', async () => {
    await languageSetting.applyProfile({ language: 'en' }, { authenticated: true })
    await localeReady() // textes anglais chargés à la demande
    expect(locale.value).toBe('en')
    await languageSetting.applyProfile({ language: 'th' }, { authenticated: true })
    await localeReady()
    expect(locale.value).toBe('th')
  })

  it('sans choix sur le profil : la langue du navigateur', async () => {
    await languageSetting.applyProfile({ language: 'en' }, { authenticated: true })
    await languageSetting.applyProfile({ language: '' }, { authenticated: true })
    expect(languageSetting.value.value).toBe('')
    expect(['fr', 'en', 'th']).toContain(locale.value)
  })

  it('visiteur : le profil du site ne change pas la langue choisie dans le navigateur', async () => {
    await setLanguage('en')
    await languageSetting.applyProfile({ language: 'th' }, { authenticated: false })
    await localeReady()
    expect(locale.value).toBe('en')
  })

  it('refuse une langue que le site ne propose pas', async () => {
    expect(await setLanguage('de')).toBe(false)
  })

  it('les textes de la langue choisie sont chargés avant de basculer', async () => {
    const { t } = await import('../src/i18n/index.js')
    await setLanguage('th')
    await localeReady()
    expect(locale.value).toBe('th')
    expect(t('connectionSteps.status.done')).not.toBe('Fait')
  })
})
