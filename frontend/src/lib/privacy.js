// Bouton Privacy de l'en-tête : masque tous les montants du site (patrimoine, gains, prix, axes des graphiques),
// pour montrer l'écran ou le PDF sans dévoiler ce que tu possèdes. Pourcentages, dates et quantités restent visibles.
//
// Le masquage se fait à l'écriture des montants, dans lib/format.js (formatAmount, money, axes de montants) : chaque
// graphique, tableau et texte qui passe par ces fonctions est refait quand on bascule, sans rien à changer ailleurs.
// Le tableau de la page GoogleSheet (cellules brutes de la feuille) est flouté. La page de présentation (données
// fictives : euro(), axisEuroFormatter) n'est pas concernée. Choix gardé par le navigateur (préférence `privacy`).

import { ref } from 'vue'
import { readPreference, writePreference } from './preferences.js'

/** true : montants masqués. Réactif : lu par format.js, il refait les textes et les graphiques qui l'appellent. */
export const privacyMode = ref(readPreference('privacy') === 'on')

export function setPrivacy(on) {
  privacyMode.value = Boolean(on)
  writePreference('privacy', on ? 'on' : null)
}

export const togglePrivacy = () => setPrivacy(!privacyMode.value)

/** Ce qui remplace les chiffres d'un montant masqué. */
export const MASK = '•••••'
