// Langue du site, pour les composants : langue active, liste des langues, changement (navigateur, et profil d'un
// compte connecté). Langues : i18n/index.js ; choix : lib/language.js. Ce composable n'en est que l'accès.

import { LANGUAGES, locale } from '../i18n/index.js'
import { setLanguage } from '../lib/language.js'

export function useLocale() {
  return { locale, languages: LANGUAGES, setLocale: setLanguage }
}
