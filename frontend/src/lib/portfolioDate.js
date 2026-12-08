// Date des positions (table `portfolio`), affichée dans l'en-tête à droite du titre Overfolio.
// La plus récente valeur de la colonne Date ; sans cette colonne, le jour de la dernière synchronisation.
// Plus ancienne que le jour (portfolioStale) : l'en-tête ajoute le lien « Actualiser le GoogleSheet ».
// Chargée une fois à l'ouverture du site, puis rechargée après « Tout actualiser » (page GoogleSheet).
// La connexion et la déconnexion rechargent tout le site : la date suit le compte sans autre appel.
// Sans accès complet, rien n'est demandé : l'API répondrait 401 ou 402, et lib/api.js renverrait vers la connexion
// ou l'abonnement, même depuis la présentation ou la page GoogleSheet.

import { computed, ref } from 'vue'
import { getTable } from './api.js'
import { findColumn, latestDate, rowsOf } from './aggregate.js'
import { hasFullAccess } from './access.js'
import { session, sessionReady } from './auth.js'

/** "AAAA-MM-JJ", ou '' (pas encore chargée, table absente ou sans date). */
export const portfolioDate = ref('')

/** Jour local "AAAA-MM-JJ" (pas UTC : à Paris, juste après minuit, ce serait encore la veille). */
export function localToday(now = new Date()) {
  const pad = (value) => String(value).padStart(2, '0')
  return `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`
}

/** Date plus ancienne qu'aujourd'hui : l'en-tête propose d'actualiser le GoogleSheet. */
export const isPortfolioDateStale = (date, today = localToday()) => Boolean(date) && date < today
export const portfolioStale = computed(() => isPortfolioDateStale(portfolioDate.value))

let lastRequest = 0

export async function loadPortfolioDate() {
  const request = ++lastRequest // une réponse tardive ne doit pas écraser la plus récente
  await sessionReady()
  if (!hasFullAccess(session)) {
    if (request === lastRequest) portfolioDate.value = ''
    return
  }
  try {
    const table = await getTable('portfolio')
    if (request !== lastRequest) return
    const column = findColumn(table.columns, ['Date'])
    portfolioDate.value = (column && latestDate(rowsOf(table), column)) || table.synced_at?.slice(0, 10) || ''
  } catch {
    // table absente (pas encore synchronisée) ou serveur injoignable : l'en-tête n'affiche pas de date
    if (request === lastRequest) portfolioDate.value = ''
  }
}
