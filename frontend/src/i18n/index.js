// Langues du site : la liste, la langue de départ et l'instance vue-i18n.
//
// - Les textes sont dans fr.json, en.json et th.json, avec exactement les mêmes clés (vérifié au build,
//   plugin « langues » de vite.config.ts). Un texte manquant s'affiche en français (fallbackLocale).
// - Seul le français est dans le fichier principal (langue par défaut et de secours) ; l'anglais et le thaï sont
//   chargés à la demande (fichiers à part), avant le premier affichage pour la langue de départ (main.ts), puis au
//   changement de langue : applyLocale attend leurs textes avant de basculer, sans passage par le français.
// - Composants : `const { t } = useI18n()` puis `{{ t('nav.charts') }}`. Hors composant (lib/, routeur) : `t()` ci-dessous.
// - Nombres et dates : lib/format.js, qui suit la langue active (intlLocale).
// - Pour ajouter une langue : une entrée dans LANGUAGES et un fichier <code>.json avec toutes les clés.
// - Choix de la langue : lib/language.js (navigateur pour un visiteur, profil pour un compte connecté).

import { watch } from 'vue'
import { createI18n } from 'vue-i18n'
import { readPreference, writePreference } from '../lib/preferences.js'
import fr from './fr.json'

/**
 * Langues proposées, dans l'ordre du menu.
 * `name` : nom de la langue dans la langue elle-même. `intl` : réglage des nombres et des dates (Intl).
 * Thaï : calendrier grégorien imposé, sinon les années s'affichent en ère bouddhiste (2026 → 2569).
 */
export const LANGUAGES = [
  { code: 'fr', name: 'Français', intl: 'fr-FR' },
  { code: 'en', name: 'English', intl: 'en-GB' },
  { code: 'th', name: 'ไทย', intl: 'th-TH-u-ca-gregory' },
]

export const DEFAULT_LOCALE = 'fr'

const known = (code) => LANGUAGES.some((language) => language.code === code)

/** Première langue du navigateur proposée par le site, sinon le français. */
export function browserLocale() {
  const browser = typeof navigator === 'undefined' ? [] : navigator.languages ?? [navigator.language]
  for (const tag of browser) {
    const code = String(tag).toLowerCase().split('-')[0]
    if (known(code)) return code
  }
  return DEFAULT_LOCALE
}

/** Choix enregistré par ce navigateur, sinon la langue du navigateur (au démarrage, avant le profil). */
export function startingLocale() {
  const saved = readPreference('locale')
  return known(saved) ? saved : browserLocale()
}

/** Code de langue proposé par le site ? */
export const isLanguage = (code) => known(code)

// Pluriel « un | plusieurs » : t('cle', { count }, count). En français 0 et 1 sont au singulier ;
// en anglais seul 1 l'est ; le thaï n'a qu'une forme (même texte des deux côtés du « | »).
const twoForms = (singular) => (choice, length) => (length < 2 ? 0 : singular(Math.abs(choice)) ? 0 : 1)

export const i18n = createI18n({
  legacy: false,
  locale: DEFAULT_LOCALE, // la langue de départ est appliquée par main.ts, une fois ses textes chargés
  fallbackLocale: DEFAULT_LOCALE,
  messages: { fr },
  pluralRules: { fr: twoForms((n) => n <= 1), en: twoForms((n) => n === 1), th: twoForms(() => false) },
})

/** Langue active (ref réactive : un calcul qui la lit est refait quand elle change). */
export const locale = i18n.global.locale

/**
 * Traduction hors composant.
 * @param {...any} args mêmes arguments que t de vue-i18n (clé, paramètres…)
 * @returns {string}
 */
export const t = (...args) => /** @type {(...args: any[]) => string} */ (i18n.global.t)(...args)

/** Liste de textes (paragraphes d'une explication…) : tableau JSON → tableau de chaînes traduites. */
export function tList(key, params = {}) {
  const list = i18n.global.tm(key)
  return Array.isArray(list) ? list.map((item) => i18n.global.rt(item, params)) : []
}

/** Réglage Intl de la langue active ('fr-FR', 'en-GB'…). Lu dans un computed, il le refait au changement de langue. */
export function intlLocale() {
  return LANGUAGES.find((language) => language.code === locale.value)?.intl ?? 'fr-FR'
}

/** Appelle `callback(code)` à chaque changement de langue (titre de l'onglet…). */
export function onLocaleChange(callback) {
  return watch(locale, callback)
}

// Textes des autres langues : un fichier chacun, chargé à la première demande
const LOADERS = {
  en: () => import('./en.json'),
  th: () => import('./th.json'),
}
const loaded = new Set([DEFAULT_LOCALE])
let wanted = DEFAULT_LOCALE
let pending = Promise.resolve()

/** Promesse du dernier changement de langue demandé (tests, attente avant une action qui dépend des textes). */
export const localeReady = () => pending

/** Charge les textes de la langue `code` s'ils ne le sont pas encore. */
export async function loadMessages(code) {
  if (loaded.has(code) || !LOADERS[code]) return
  const module = await LOADERS[code]()
  i18n.global.setLocaleMessage(code, module.default)
  loaded.add(code)
}

/**
 * Bascule sur la langue `code` une fois ses textes chargés (tout de suite s'ils le sont). Si une autre langue est
 * demandée entre-temps, c'est elle qui gagne. Textes introuvables (réseau coupé) : la langue active ne change pas.
 * @returns {Promise<void>}
 */
export function applyLocale(code) {
  if (!known(code)) return Promise.resolve()
  wanted = code
  if (loaded.has(code)) {
    locale.value = code
    pending = Promise.resolve()
    return pending
  }
  pending = loadMessages(code)
    .then(() => {
      if (wanted === code) locale.value = code
    })
    .catch(() => {})
  return pending
}

/**
 * Change de langue et s'en souvient dans le navigateur (tests, démarrage). Le menu du compte passe par setLanguage de
 * lib/language.js, qui enregistre aussi le choix sur le profil d'un compte connecté.
 */
export function setLocale(code) {
  if (!known(code)) return
  writePreference('locale', code)
  return applyLocale(code)
}

// <html lang="…"> suit la langue : lecteurs d'écran, césure, police du système pour le thaï
if (typeof document !== 'undefined') {
  watch(locale, (code) => (document.documentElement.lang = code), { immediate: true })
}
