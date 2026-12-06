// Langue choisie dans le menu du compte (LanguageSelect.vue), gardée comme le mode sombre (lib/profileSetting.js,
// appliquée par lib/profile.js) : par le navigateur pour un visiteur (préférence `locale`), sur le profil d'un compte
// connecté (champ `language`), donc retrouvée sur tous ses appareils.
//
// Valeur : 'fr', 'en', 'th', ou '' tant que rien n'est choisi : le site prend alors la langue du navigateur
// (browserLocale de i18n/index.js), sinon le français. La langue active de vue-i18n suit la valeur.

import { watch } from 'vue'
import { applyLocale, browserLocale, isLanguage } from '../i18n/index.js'
import { createProfileSetting } from './profileSetting.js'

export const languageSetting = createProfileSetting({
  field: 'language',
  preference: 'locale',
  default: '',
  validate: (raw) => (raw === '' || raw === null || raw === undefined ? '' : isLanguage(raw) ? raw : null),
  toPreference: (code) => code,
  onlyWhenSignedIn: true,
})

// La langue active suit le choix ; sans choix, celle du navigateur (textes chargés d'abord : i18n/index.js)
watch(languageSetting.value, (code) => applyLocale(code || browserLocale()), { flush: 'sync' })

/** Choix du menu du compte : appliqué tout de suite, enregistré sur le profil d'un compte connecté. */
export const setLanguage = (code) => languageSetting.set(code)
