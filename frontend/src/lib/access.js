// Pages du site selon le niveau d'accès (mêmes règles que le serveur : backend/core/access.py).
//
//   publiques      présentation (/) et connexion (/newpage) : sans session ;
//   membres        GoogleSheet (/googlesheet, /googlesheet/tutorial) et abonnement (/abonnement) : compte connecté, même sans accès complet,
//                  pour brancher sa feuille et vérifier qu'Overfolio la lit bien ;
//   accès complet  tout le reste (Charts, Simulation, Models…).
//
// Le serveur refuse de toute façon l'API à qui n'a pas le droit (401, 402 subscription_required) : la garde du
// routeur évite seulement d'ouvrir une page qui ne pourrait rien afficher.

import { LOGIN_PATH } from './auth.js'

export const SUBSCRIPTION_PATH = '/abonnement'
export const PUBLIC_PATHS = new Set(['/', LOGIN_PATH])
export const MEMBER_PATHS = new Set(['/googlesheet', '/googlesheet/tutorial', SUBSCRIPTION_PATH])

/**
 * Où mène une navigation vers `to` : true (la page s'ouvre) ou l'adresse à ouvrir à la place, avec la page demandée
 * en `next`. `session` : { authenticated, level } (lib/auth.js).
 */
export function guardTarget(to, session) {
  if (PUBLIC_PATHS.has(to.path)) return true
  if (!session.authenticated) return { path: LOGIN_PATH, query: { next: to.fullPath } }
  if (session.level === 'full' || MEMBER_PATHS.has(to.path)) return true
  return { path: SUBSCRIPTION_PATH, query: { next: to.fullPath } }
}

/** Vrai si le compte a un accès complet (tout le site). */
export const hasFullAccess = (session) => Boolean(session.authenticated && session.level === 'full')
