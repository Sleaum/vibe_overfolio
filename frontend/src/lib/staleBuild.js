// Onglet resté ouvert pendant une mise en ligne : la page garde l'ancien index.html, qui demande des fichiers aux
// noms hashés que le nouveau build a remplacés (dist/ est vidé à chaque build). Changer de page échoue alors
// (« Failed to fetch dynamically imported module »). On recharge la page, sur l'adresse demandée : elle récupère le
// nouvel index.html (servi sans cache par nginx/default.conf) et ses fichiers.
// Pas de boucle : au plus un rechargement toutes les 10 secondes (marqueur dans sessionStorage, propre à l'onglet ;
// ce n'est pas une préférence, d'où l'absence de lib/preferences.js).

const KEY = 'overfolio:stale-build-reload'
const MIN_INTERVAL = 10_000

/** Vrai si l'erreur vient d'un fichier du build qui n'existe plus (messages de Chrome, Safari et Firefox). */
export function isStaleBuildError(error) {
  const message = String(error?.message ?? error ?? '')
  return /Failed to fetch dynamically imported module|Importing a module script failed|error loading dynamically imported module|Unable to preload CSS/i.test(
    message,
  )
}

/**
 * Recharge la page (sur `target` s'il est donné), sauf si un rechargement vient d'avoir lieu. Renvoie vrai si la
 * page se recharge. `env` : pour les tests ({ storage, now, go }).
 */
export function reloadOnce(target, env = {}) {
  const storage = env.storage ?? (typeof sessionStorage !== 'undefined' ? sessionStorage : null)
  const now = env.now ?? Date.now()
  const go = env.go ?? ((url) => (url ? window.location.assign(url) : window.location.reload()))
  let last = 0
  try {
    last = Number(storage?.getItem(KEY)) || 0
  } catch {
    // stockage indisponible (navigation privée stricte) : on recharge quand même, une seule fois par erreur
  }
  if (last && now - last < MIN_INTERVAL) return false
  try {
    storage?.setItem(KEY, String(now))
  } catch {
    // idem
  }
  go(target)
  return true
}

/** Branche le rechargement : erreurs de préchargement de Vite, et pages du routeur qui ne se chargent plus. */
export function reloadOnStaleBuild(router) {
  window.addEventListener('vite:preloadError', (event) => {
    if (reloadOnce()) event.preventDefault() // la page se recharge : pas d'erreur affichée entre-temps
  })
  router.onError((error, to) => {
    if (isStaleBuildError(error)) reloadOnce(to?.fullPath)
  })
}
