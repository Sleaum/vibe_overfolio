// Devises du graphique « Patrimoine par devise » (lib/charts/flowCurrency.js).
//
// Devises proposées : celles que le serveur sait calculer avec les taux de la BCE (table.currencies_available,
// wealth/currencies.py), et celles qui ont une colonne dans la feuille. Le serveur n'envoie en colonnes que les
// devises cochées (ou EUR, USD, CHF, THB tant que rien n'est choisi), plus la devise d'affichage de l'en-tête
// (lib/displayCurrency.js) : en cocher une nouvelle recharge la table.
// Le choix est gardé sur le profil, en base (PUT /api/profile/ { chart_currencies }) : celui du compte connecté,
// sinon celui du site. Choix vide = devises par défaut. Enregistrement et retour en arrière : lib/profileSetting.js.

import { currencyColumn } from './charts/flowData.js'
import { displayCurrency } from './displayCurrency.js'
import { createProfileSetting } from './profileSetting.js'

/** Devises connues, dans l'ordre d'affichage. */
export const KNOWN_CURRENCIES = ['EUR', 'USD', 'CHF', 'THB']

const CODE = /^[A-Z]{3}$/

const valid = (list) => [...new Set((Array.isArray(list) ? list : []).map((code) => String(code).toUpperCase()))].filter((code) => CODE.test(code))

export const chartCurrenciesSetting = createProfileSetting({ field: 'chart_currencies', default: () => [], validate: valid })

/** Devises cochées (réactif : le graphique se redessine quand le choix change). */
export const chartCurrencies = chartCurrenciesSetting.value
/** Dernière erreur d'enregistrement du choix (message déjà traduit), sinon ''. */
export const currencyError = chartCurrenciesSetting.error

/**
 * Devises de la table : `shown` = [{ code, column }] celles qui ont une colonne (feuille ou calcul du serveur),
 * `more` = codes que le serveur peut ajouter (à cocher : la table est rechargée avec leur colonne).
 */
export function availableCurrencies(table) {
  const offered = [...new Set([...KNOWN_CURRENCIES, ...(table?.currencies_available ?? [])])]
  const order = table?.currencies_available?.length ? [...table.currencies_available, ...KNOWN_CURRENCIES] : KNOWN_CURRENCIES
  const codes = [...new Set(order)].filter((code) => offered.includes(code))
  const shown = codes.map((code) => ({ code, column: currencyColumn(table, code) })).filter((item) => item.column)
  const more = (table?.currencies_available ?? []).filter((code) => !shown.some((item) => item.code === code))
  return { shown, more }
}

/**
 * Devises à afficher parmi celles disponibles : le choix enregistré, sinon EUR, USD, CHF et THB, sinon toutes.
 * La devise d'affichage de l'en-tête (lib/displayCurrency.js) en fait toujours partie : c'est la devise principale,
 * celle des autres graphiques de Flow, que le serveur envoie toujours en colonne.
 */
export function selectedCurrencies(available) {
  const codes = available.map((item) => item.code)
  const chosen = chartCurrencies.value.filter((code) => codes.includes(code))
  const known = codes.filter((code) => KNOWN_CURRENCIES.includes(code))
  const base = chosen.length ? chosen : known.length ? known : codes
  return codes.filter((code) => base.includes(code) || code === displayCurrency.value)
}

/** Enregistre le choix ; affiché tout de suite, remis comme avant si le serveur refuse. Vrai si enregistré. */
export const setChartCurrencies = (codes) => chartCurrenciesSetting.set(codes)
