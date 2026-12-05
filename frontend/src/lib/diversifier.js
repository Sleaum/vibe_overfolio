// Frontière avec un actif diversifiant (page Models > Target, components/models/DiversifierFrontier.vue) : ton
// portefeuille (ta répartition d'aujourd'hui, ta cible ou un portefeuille modèle, composables/useTestedPortfolio.js)
// et un actif ajouté, choisi par onglet (or, immobilier, monétaire, managed futures, bitcoin ou réglages libres).
// Fonctions pures : testables sans navigateur.
//
// - Portefeuille : ses classes d'actifs exprimées en séries historiques de Damodaran (testable() de lib/backtest.js),
//   rendement attendu w·μ et volatilité √(w·Σ·w) sur la période choisie (lib/parametric.js). La part sans
//   historique (cryptos…) est mise de côté et le reste ramené à 100 %, comme dans Simulation.
// - Actif ajouté : rendement attendu, volatilité et corrélation avec le portefeuille. Préremplis par l'historique de
//   la période quand la série existe (or, immobilier, monétaire), sinon par des hypothèses de départ écrites ici
//   (managed futures, bitcoin, sur mesure) : leurs corrélations avec les actions et avec les obligations donnent la
//   corrélation avec le portefeuille, selon ses parts d'actions et d'obligations.
// - Mélanges : x % de l'actif ajouté et le reste du portefeuille, par pas de 2 %, colorés par ratio de Sharpe
//   ((rendement - taux sans risque) / volatilité). Frontière : la partie efficace de ces mélanges.
// - Portefeuille tangent : le mélange au meilleur ratio de Sharpe. Droite de levier : prêter au taux sans risque
//   (levier < 1) ou emprunter au taux sans risque + spread (levier > 1) pour amplifier le portefeuille tangent ;
//   repères : même volatilité que le portefeuille, et même rendement.

import { PARAM_SERIES, portfolioStats } from './parametric.js'

const index = (series) => PARAM_SERIES.indexOf(series)
const BILLS = index('bills')
// Séries liées aux actions et aux obligations, pour les hypothèses de corrélation
const EQUITY_LIKE = ['stocks', 'smallCaps']
const BOND_LIKE = ['bonds', 'bills']

/**
 * Onglets de l'actif ajouté. `series` : série historique de lib/backtestData.js (paramètres tirés de la période) ;
 * `assumed` : hypothèses de départ quand le site n'a pas d'historique long (rendement, volatilité, corrélations
 * avec les actions et avec les obligations).
 */
export const DIVERSIFIERS = [
  { key: 'gold', series: 'gold' },
  { key: 'realEstate', series: 'realEstate' },
  { key: 'bills', series: 'bills' },
  // Tendance (CTA) : rendement et volatilité de long terme des indices de managed futures, peu liés aux actions
  { key: 'managedFutures', assumed: { mean: 0.05, vol: 0.15, corrStocks: 0, corrBonds: 0.2 } },
  // Historique court (depuis 2010) et très volatil : hypothèse prudente, à régler
  { key: 'bitcoin', assumed: { mean: 0.15, vol: 0.65, corrStocks: 0.3, corrBonds: 0.1 } },
  // Réglages libres : un actif peu rentable mais non corrélé
  { key: 'custom', assumed: { mean: 0.04, vol: 0.1, corrStocks: 0, corrBonds: 0 } },
]

/** Rendement attendu et volatilité du portefeuille (poids par série, dans l'ordre de PARAM_SERIES). */
export const portfolioAsset = (stats, weights) => portfolioStats(weights, stats)

/**
 * Paramètres de départ de l'actif ajouté : { mean, vol, corr, historical }, `corr` étant la corrélation avec le
 * portefeuille. Historique : covariance de la série avec chaque série du portefeuille. Hypothèse : corrélation
 * `corrStocks` avec les séries d'actions, `corrBonds` avec les obligations et le monétaire, nulle avec le reste.
 */
export function diversifierDefaults(key, stats, weights) {
  const item = DIVERSIFIERS.find((d) => d.key === key) ?? DIVERSIFIERS[0]
  const base = portfolioAsset(stats, weights)
  let mean
  let vol
  let cov = 0
  if (item.assumed) {
    ;({ mean, vol } = item.assumed)
    PARAM_SERIES.forEach((series, i) => {
      const rho = EQUITY_LIKE.includes(series) ? item.assumed.corrStocks : BOND_LIKE.includes(series) ? item.assumed.corrBonds : 0
      cov += weights[i] * rho * vol * stats.vol[i]
    })
  } else {
    const d = index(item.series)
    mean = stats.mean[d]
    vol = stats.vol[d]
    weights.forEach((w, i) => (cov += w * stats.cov[i][d]))
  }
  const corr = base.vol > 0 && vol > 0 ? Math.max(-1, Math.min(1, cov / (base.vol * vol))) : 0
  return { mean, vol, corr, historical: !item.assumed }
}

/** Taux sans risque de départ : rendement moyen des bons du Trésor à 3 mois sur la période. */
export const defaultRiskFree = (stats) => stats.mean[BILLS]

const sharpe = (p, riskFree) => (p.vol > 0 ? (p.mean - riskFree) / p.vol : 0)

/** Mélange : part `x` de l'actif ajouté, le reste dans le portefeuille ; w = [portefeuille, actif ajouté]. */
function mix(base, params, x) {
  const cov = params.corr * base.vol * params.vol
  const variance = (1 - x) ** 2 * base.vol ** 2 + x ** 2 * params.vol ** 2 + 2 * x * (1 - x) * cov
  return { mean: (1 - x) * base.mean + x * params.mean, vol: Math.sqrt(Math.max(0, variance)), w: [1 - x, x] }
}

/** Rendement attendu d'un levier `L` sur le portefeuille tangent : prêt sous 1, emprunt au-dessus. */
export function leveredMean(tangent, L, riskFree, spread) {
  return L <= 1 ? riskFree + L * (tangent.mean - riskFree) : L * tangent.mean - (L - 1) * (riskFree + spread)
}

/** Levier qui donne le rendement `target` (prêt ou emprunt), ou null si le portefeuille tangent ne le permet pas. */
function leverageFor(tangent, target, riskFree, spread) {
  if (!(tangent.mean > riskFree)) return null
  const lend = (target - riskFree) / (tangent.mean - riskFree)
  if (lend <= 1) return lend > 0 ? lend : null
  const cost = riskFree + spread
  return tangent.mean > cost ? (target - cost) / (tangent.mean - cost) : null
}

/** Rendement de la frontière à une volatilité donnée (interpolation linéaire), ou null hors de la courbe. */
function frontierAt(curve, vol) {
  const sorted = [...curve].sort((a, b) => a.vol - b.vol)
  for (let k = 1; k < sorted.length; k++) {
    const a = sorted[k - 1]
    const b = sorted[k]
    if (vol >= a.vol && vol <= b.vol) return b.vol === a.vol ? b.mean : a.mean + ((b.mean - a.mean) * (vol - a.vol)) / (b.vol - a.vol)
  }
  return null
}

/**
 * Tout ce que dessine le graphique. options : { stats, weights, params, riskFree, spread, leverage } ; `weights` :
 * poids du portefeuille par série (ordre de PARAM_SERIES), `params` : { mean, vol, corr } de l'actif ajouté.
 */
export function diversifierModel({ stats, weights, params, riskFree, spread, leverage }) {
  const base = portfolioAsset(stats, weights)
  const withSharpe = (p) => ({ ...p, sharpe: sharpe(p, riskFree) })

  // Mélanges affichés : pas de 2 % ; calcul fin (pas de 0,1 %) pour la frontière et le portefeuille tangent
  const cloud = Array.from({ length: 51 }, (_, k) => withSharpe(mix(base, params, k / 50)))
  const fine = Array.from({ length: 1001 }, (_, k) => mix(base, params, k / 1000))
  const low = fine.reduce((best, p, k) => (p.vol < fine[best].vol ? k : best), 0)
  // Partie efficace : du mélange de moindre risque vers celui des deux qui rapporte le plus
  const curve = params.mean >= base.mean ? fine.slice(low) : fine.slice(0, low + 1).reverse()
  const best = fine.reduce((top, p) => (sharpe(p, riskFree) > sharpe(top, riskFree) ? p : top), fine[0])
  const tangent = best.mean > riskFree ? withSharpe(best) : null
  const portfolio = withSharpe({ ...base, w: [1, 0] })
  const added = withSharpe({ mean: params.mean, vol: params.vol, w: [0, 1] })

  const result = { base: portfolio, added, cloud, curve, tangent, line: [], below: [], sameVol: null, sameReturn: null }
  if (!tangent || !leverage) return result

  // Droite de levier, du taux sans risque jusqu'à un peu au-delà du risque le plus grand affiché
  const maxVol = Math.max(base.vol, params.vol, tangent.vol) * 1.15
  const steps = 120
  const maxL = maxVol / tangent.vol
  for (let k = 0; k <= steps; k++) {
    const L = (maxL * k) / steps
    const point = { L, vol: L * tangent.vol, mean: leveredMean(tangent, L, riskFree, spread) }
    const onCurve = L > 1 ? frontierAt(curve, point.vol) : null
    point.under = onCurve !== null && point.mean < onCurve - 1e-6
    result.line.push(point)
  }
  // Morceaux sous la frontière (en rouge) : suites de points consécutifs
  let run = []
  for (const point of result.line) {
    if (point.under) run.push(point)
    else if (run.length) {
      result.below.push(run)
      run = []
    }
  }
  if (run.length) result.below.push(run)

  // Même volatilité que le portefeuille, puis même rendement (levier de prêt ou d'emprunt)
  if (base.vol > 0) {
    const L = base.vol / tangent.vol
    result.sameVol = { L, vol: base.vol, mean: leveredMean(tangent, L, riskFree, spread) }
  }
  const L = leverageFor(tangent, base.mean, riskFree, spread)
  if (L !== null) result.sameReturn = { L, vol: L * tangent.vol, mean: base.mean }
  return result
}
