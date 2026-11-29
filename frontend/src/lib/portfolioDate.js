// Date des positions (table `portfolio`), affichée dans l'en-tête à droite du titre Overfolio.
// La plus récente valeur de la colonne Date ; sans cette colonne, le jour de la dernière synchronisation.
// Chargée une fois à l'ouverture du site, puis rechargée après « Tout actualiser » (page GoogleSheet).
// La connexion et la déconnexion rechargent tout le site : la date suit le compte sans autre appel.
// Sans accès complet, rien n'est demandé : l'API répondrait 401 ou 402, et lib/api.js renverrait vers la connexion
// ou l'abonnement, même depuis la présentation ou la page GoogleSheet.

import { ref } from 'vue'
import { getTable } from './api.js'
import { findColumn, latestDate, rowsOf } from './aggregate.js'
import { hasFullAccess } from './access.js'
import { session, sessionReady } from './auth.js'

/** "AAAA-MM-JJ", ou '' (pas encore chargée, table absente ou sans date). */
export const portfolioDate = ref('')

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
