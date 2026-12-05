// Frontière avec un actif diversifiant (page Models > Target, components/models/DiversifierFrontier.vue) : les actifs
// de ton portefeuille (ta répartition d'aujourd'hui, brute ou nette, ta cible ou un portefeuille modèle :
// composables/useTestedPortfolio.js), chacun séparément, et un actif ajouté choisi par onglet (or, immobilier,
// monétaire, managed futures, bitcoin ou réglages libres). Fonctions pures : testables sans navigateur.
//
// - Actifs du portefeuille : ses classes d'actifs exprimées en séries historiques de Damodaran (testable() de
//   lib/backtest.js) ; chaque série détenue est un actif, avec sa moyenne, sa volatilité et ses corrélations sur la
//   période choisie (lib/parametric.js). La part sans historique (cryptos…) est mise de côté, comme dans Simulation.
// - Actif ajouté : rendement attendu, volatilité et corrélation avec chacun des actifs du portefeuille. Préremplis par
//   l'historique quand la série existe (or, immobilier, monétaire), sinon par des hypothèses de départ écrites ici
//   (managed futures, bitcoin, sur mesure : corrélation `corrStocks` avec les actions, `corrBonds` avec les
//   obligations et le monétaire, nulle avec le reste). Si l'actif ajouté est déjà dans le portefeuille (de l'or dans
//   un portefeuille qui en a), c'est le même actif : ses réglages s'appliquent aussi à la part déjà détenue.
// - Nuage : 1 500 répartitions tirées au hasard (graine fixe, mêmes points à chaque calcul) entre tous ces actifs,
//   sans vente à découvert, colorées par ratio de Sharpe ((rendement - taux sans risque) / volatilité). Frontière
//   efficiente exacte (lib/parametric.js) avec l'actif ajouté, et sans lui (tes actifs seuls, réorganisés).
// - Portefeuille tangent : le point de la frontière au meilleur ratio de Sharpe. Droite de levier : prêter au taux sans
//   risque (levier < 1) ou emprunter au taux sans risque + spread (levier > 1) ; repères à même volatilité et à même
//   rendement que ton portefeuille.

import { PARAM_SERIES, frontier, portfolioStats } from './parametric.js'

const index = (series) => PARAM_SERIES.indexOf(series)
const BILLS = index('bills')
// Séries liées aux actions et aux obligations, pour les hypothèses de corrélation
const EQUITY_LIKE = ['stocks', 'smallCaps']
const BOND_LIKE = ['bonds', 'bills']
const MIN_WEIGHT = 0.0005 // en dessous, une série n'est pas considérée comme détenue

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
const itemOf = (key) => DIVERSIFIERS.find((d) => d.key === key) ?? DIVERSIFIERS[0]

/** Séries détenues par le portefeuille (poids dans l'ordre de PARAM_SERIES), hors celle de l'actif ajouté. */
export function heldSeries(weights, key) {
  const own = itemOf(key).series
  return PARAM_SERIES.filter((series, i) => weights[i] > MIN_WEIGHT && series !== own)
}

/**
 * Paramètres de départ de l'actif ajouté : { mean, vol, corr: { série: corrélation }, historical } pour chaque série
 * détenue (heldSeries).
 */
export function diversifierDefaults(key, stats, weights) {
  const item = itemOf(key)
  const corr = {}
  for (const series of heldSeries(weights, key)) {
    const i = index(series)
    if (item.assumed) corr[series] = EQUITY_LIKE.includes(series) ? item.assumed.corrStocks : BOND_LIKE.includes(series) ? item.assumed.corrBonds : 0
    else corr[series] = stats.corr[i][index(item.series)]
  }
  if (item.assumed) return { mean: item.assumed.mean, vol: item.assumed.vol, corr, historical: false }
  const d = index(item.series)
  return { mean: stats.mean[d], vol: stats.vol[d], corr, historical: true }
}

/** Taux sans risque de départ : rendement moyen des bons du Trésor à 3 mois sur la période. */
export const defaultRiskFree = (stats) => stats.mean[BILLS]

/**
 * Actifs du calcul : les séries détenues puis l'actif ajouté. { series, mean, vol, corr, cov, base } ; `base` : poids
 * de ton portefeuille sur ces actifs (la part d'une série identique à l'actif ajouté va à l'actif ajouté).
 */
export function buildAssets(stats, weights, key, params) {
  const item = itemOf(key)
  const held = heldSeries(weights, key)
  const idx = held.map(index)
  const n = held.length + 1
  const mean = [...idx.map((i) => stats.mean[i]), params.mean]
  const vol = [...idx.map((i) => stats.vol[i]), params.vol]
  const corr = Array.from({ length: n }, (_, a) =>
    Array.from({ length: n }, (_, b) => {
      if (a === b) return 1
      if (a < n - 1 && b < n - 1) return stats.corr[idx[a]][idx[b]]
      const series = held[a < n - 1 ? a : b]
      return params.corr[series] ?? 0
    }),
  )
  const cov = corr.map((row, a) => row.map((c, b) => c * vol[a] * vol[b]))
  const own = item.series ? weights[index(item.series)] ?? 0 : 0
  const base = [...idx.map((i) => weights[i]), own]
  const sum = base.reduce((s, w) => s + w, 0) || 1
  return { series: held, mean, vol, corr, cov, base: base.map((w) => w / sum) }
}

/** Les corrélations réglées peuvent-elles exister ensemble ? (matrice semi-définie positive : Cholesky aboutit) */
export function correlationsConsistent(corr) {
  const n = corr.length
  const L = Array.from({ length: n }, () => new Array(n).fill(0))
  for (let i = 0; i < n; i++) {
    for (let j = 0; j <= i; j++) {
      let sum = corr[i][j]
      for (let k = 0; k < j; k++) sum -= L[i][k] * L[j][k]
      if (i === j) {
        if (sum < -1e-9) return false
        L[i][i] = Math.sqrt(Math.max(sum, 0))
      } else L[i][j] = L[j][j] > 1e-12 ? sum / L[j][j] : 0
    }
  }
  return true
}

const sharpe = (p, riskFree) => (p.vol > 0 ? (p.mean - riskFree) / p.vol : 0)

/** Portefeuille au meilleur ratio de Sharpe d'une frontière, ou null si aucun ne rapporte plus que le taux sans risque. */
function bestSharpe(curve, riskFree) {
  const best = curve.reduce((top, p) => (sharpe(p, riskFree) > sharpe(top, riskFree) ? p : top), curve[0])
  return best.mean > riskFree ? { ...best, sharpe: sharpe(best, riskFree) } : null
}

/** Répartitions tirées au hasard, toujours les mêmes (graine fixe) : poids positifs de somme 1. */
function randomWeights(n, count) {
  let seed = 20261205
  const random = () => {
    seed = (seed * 1664525 + 1013904223) % 4294967296
    return (seed + 0.5) / 4294967296
  }
  const out = []
  for (let k = 0; k < count; k++) {
    // Loi de Dirichlet : -log(u) normalisés ; la puissance étale les points vers les bords
    const g = Array.from({ length: n }, () => (-Math.log(random())) ** 1.6)
    const sum = g.reduce((s, x) => s + x, 0)
    out.push(g.map((x) => x / sum))
  }
  return out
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
  for (let k = 1; k < curve.length; k++) {
    const a = curve[k - 1]
    const b = curve[k]
    if (vol >= a.vol && vol <= b.vol) return b.vol === a.vol ? b.mean : a.mean + ((b.mean - a.mean) * (vol - a.vol)) / (b.vol - a.vol)
  }
  return null
}

/**
 * Tout ce que dessine le graphique. options : { stats, weights, key, params, riskFree, spread, leverage } ;
 * `weights` : poids du portefeuille par série (ordre de PARAM_SERIES) ; `key` : onglet de l'actif ajouté ;
 * `params` : diversifierDefaults(), éventuellement réglés. Poids des résultats dans l'ordre de `assets.series`, puis
 * l'actif ajouté.
 */
export function diversifierModel({ stats, weights, key, params, riskFree, spread, leverage }) {
  const assets = buildAssets(stats, weights, key, params)
  const n = assets.mean.length
  const withSharpe = (p) => ({ ...p, sharpe: sharpe(p, riskFree) })
  const point = (w) => withSharpe({ ...portfolioStats(w, assets), w })

  const cloud = randomWeights(n, n > 1 ? 1500 : 1).map(point)
  const curve = frontier(assets, 80)
  const tangent = bestSharpe(frontier(assets, 200), riskFree)
  const base = point(assets.base)

  // Sans l'actif ajouté : tes actifs seuls, réorganisés (poids 0 pour l'actif ajouté)
  const m = n - 1
  let without = { curve: [], tangent: null }
  if (m > 0) {
    const sub = { mean: assets.mean.slice(0, m), cov: assets.cov.slice(0, m).map((row) => row.slice(0, m)) }
    const pad = (p) => ({ ...p, w: [...p.w, 0] })
    const best = bestSharpe(frontier(sub, 200), riskFree)
    without = { curve: frontier(sub, 60).map(pad), tangent: best && pad(best) }
  }
  // Ton portefeuille tel quel est lui-même une façon d'organiser tes actifs : quand l'actif ajouté en fait déjà partie
  // (de l'or dans un portefeuille qui en a), les autres actifs seuls peuvent faire moins bien que lui
  if (base.mean > riskFree && (!without.tangent || base.sharpe > without.tangent.sharpe)) without.tangent = base

  const result = {
    assets,
    consistent: correlationsConsistent(assets.corr),
    cloud,
    curve,
    tangent,
    base,
    without,
    line: [],
    below: [],
    sameVol: null,
    sameReturn: null,
  }
  if (!tangent || !leverage) return result

  // Droite de levier, du taux sans risque jusqu'à un peu au-delà du risque le plus grand affiché
  const maxVol = Math.max(...assets.vol, tangent.vol, base.vol) * 1.15
  const steps = 120
  const maxL = maxVol / tangent.vol
  for (let k = 0; k <= steps; k++) {
    const L = (maxL * k) / steps
    const p = { L, vol: L * tangent.vol, mean: leveredMean(tangent, L, riskFree, spread) }
    const onCurve = L > 1 ? frontierAt(curve, p.vol) : null
    p.under = onCurve !== null && p.mean < onCurve - 1e-6
    result.line.push(p)
  }
  // Morceaux sous la frontière (en rouge) : suites de points consécutifs
  let run = []
  for (const p of result.line) {
    if (p.under) run.push(p)
    else if (run.length) {
      result.below.push(run)
      run = []
    }
  }
  if (run.length) result.below.push(run)

  // Même volatilité que ton portefeuille, puis même rendement (levier de prêt ou d'emprunt)
  if (base.vol > 0) {
    const L = base.vol / tangent.vol
    result.sameVol = { L, vol: base.vol, mean: leveredMean(tangent, L, riskFree, spread) }
  }
  const L = leverageFor(tangent, base.mean, riskFree, spread)
  if (L !== null) result.sameReturn = { L, vol: L * tangent.vol, mean: base.mean }
  return result
}
