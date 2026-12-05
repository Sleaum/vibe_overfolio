// Frontière avec un actif diversifiant (page Models > Diversifier) : actions, obligations et un
// troisième actif choisi par onglet (or, immobilier, bons du Trésor, managed futures, bitcoin ou réglages libres).
// Fonctions pures : testables sans navigateur.
//
// - Actions et obligations : moyenne, volatilité et corrélation des séries de Damodaran sur la période choisie
//   (lib/parametric.js, seriesStats).
// - Diversifiant : rendement attendu, volatilité et corrélations avec les actions et les obligations. Préremplis par
//   l'historique quand la série existe dans lib/backtestData.js (or, immobilier, bons du Trésor), sinon par des
//   hypothèses de départ écrites ici (managed futures, bitcoin), modifiables sur la page.
// - Nuage : toutes les répartitions par pas de 5 %, sans vente à découvert, colorées par leur ratio de Sharpe
//   ((rendement - taux sans risque) / volatilité). Frontière : lib/parametric.js (frontier, calcul exact).
// - Portefeuille tangent : le point de la frontière au meilleur ratio de Sharpe. Droite de levier : prêter au taux sans
//   risque (levier < 1) ou emprunter au taux sans risque + spread (levier > 1) pour amplifier le portefeuille tangent.
// - Comparaison : la frontière et le portefeuille tangent des actions et obligations seules (sans le diversifiant), et
//   le 60/40 en repère : l'écart entre les deux frontières est ce qu'apporte le diversifiant.
// - Corrélations cohérentes : les trois corrélations réglées doivent pouvoir exister ensemble (matrice semi-définie
//   positive) ; sinon `consistent` est faux et la page le signale.

import { PARAM_SERIES, frontier, portfolioStats } from './parametric.js'

const index = (series) => PARAM_SERIES.indexOf(series)
const STOCKS = index('stocks')
const BONDS = index('bonds')
const BILLS = index('bills')

/**
 * Onglets du diversifiant. `series` : série historique de lib/backtestData.js (paramètres tirés de la période) ;
 * `assumed` : hypothèses de départ quand le site n'a pas d'historique long (rendement, volatilité, corrélations).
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

/** Paramètres de départ d'un diversifiant pour des statistiques de période : { mean, vol, corrStocks, corrBonds, historical }. */
export function diversifierDefaults(key, stats) {
  const item = DIVERSIFIERS.find((d) => d.key === key) ?? DIVERSIFIERS[0]
  if (item.assumed) return { ...item.assumed, historical: false }
  const i = index(item.series)
  return { mean: stats.mean[i], vol: stats.vol[i], corrStocks: stats.corr[i][STOCKS], corrBonds: stats.corr[i][BONDS], historical: true }
}

/** Taux sans risque de départ : rendement moyen des bons du Trésor à 3 mois sur la période. */
export const defaultRiskFree = (stats) => stats.mean[BILLS]

/** Statistiques des trois actifs (actions, obligations, diversifiant), au format de lib/parametric.js. */
export function threeAssets(stats, params) {
  const mean = [stats.mean[STOCKS], stats.mean[BONDS], params.mean]
  const vol = [stats.vol[STOCKS], stats.vol[BONDS], params.vol]
  const corr = [
    [1, stats.corr[STOCKS][BONDS], params.corrStocks],
    [stats.corr[STOCKS][BONDS], 1, params.corrBonds],
    [params.corrStocks, params.corrBonds, 1],
  ]
  const cov = corr.map((row, i) => row.map((c, j) => c * vol[i] * vol[j]))
  return { mean, vol, corr, cov }
}

const sharpe = (p, riskFree) => (p.vol > 0 ? (p.mean - riskFree) / p.vol : 0)

/**
 * Les trois corrélations peuvent-elles exister ensemble ? Une matrice 3×3 de corrélations est valide quand son
 * déterminant est positif ou nul : 1 + 2abc − a² − b² − c² ≥ 0 (a, b, c : les trois corrélations deux à deux).
 */
export function correlationsConsistent(corr) {
  const [a, b, c] = [corr[0][1], corr[0][2], corr[1][2]]
  return 1 + 2 * a * b * c - a * a - b * b - c * c >= -1e-9
}

/** Portefeuille au meilleur ratio de Sharpe d'une frontière, ou null si aucun ne rapporte plus que le taux sans risque. */
function bestSharpe(curve, riskFree) {
  const best = curve.reduce((top, p) => (sharpe(p, riskFree) > sharpe(top, riskFree) ? p : top), curve[0])
  return best.mean > riskFree ? { ...best, sharpe: sharpe(best, riskFree) } : null
}

/** Rendement attendu d'un levier `L` sur le portefeuille tangent : prêt sous 1, emprunt au-dessus. */
export function leveredMean(tangent, L, riskFree, spread) {
  return L <= 1 ? riskFree + L * (tangent.mean - riskFree) : L * tangent.mean - (L - 1) * (riskFree + spread)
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
 * Tout ce que dessine le graphique. options : { stats, params, riskFree, spread, leverage }.
 * Poids dans l'ordre actions, obligations, diversifiant.
 */
export function diversifierModel({ stats, params, riskFree, spread, leverage }) {
  const assets = threeAssets(stats, params)

  // Nuage : pas de 5 %
  const cloud = []
  for (let a = 0; a <= 20; a++) {
    for (let b = 0; a + b <= 20; b++) {
      const w = [a / 20, b / 20, (20 - a - b) / 20]
      const p = portfolioStats(w, assets)
      cloud.push({ ...p, w, sharpe: sharpe(p, riskFree) })
    }
  }

  const curve = frontier(assets, 80)
  const tangent = bestSharpe(frontier(assets, 240), riskFree)

  // Sans le diversifiant : actions et obligations seules (poids 0 pour le troisième actif)
  const pair = { mean: assets.mean.slice(0, 2), cov: assets.cov.slice(0, 2).map((row) => row.slice(0, 2)) }
  const pad = (p) => ({ ...p, w: [...p.w, 0] })
  const withoutCurve = frontier(pair, 60).map(pad)
  const withoutBest = bestSharpe(frontier(pair, 240), riskFree)
  const without = { curve: withoutCurve, tangent: withoutBest && pad(withoutBest) }
  const classic = portfolioStats([0.6, 0.4, 0], assets)
  const reference = { ...classic, w: [0.6, 0.4, 0], sharpe: sharpe(classic, riskFree) }

  const stocks = { mean: assets.mean[0], vol: assets.vol[0] }
  const consistent = correlationsConsistent(assets.corr)
  const result = { assets, cloud, curve, tangent, without, reference, stocks, consistent, line: [], below: [], toStocksVol: null, toStocksReturn: null }
  if (!tangent || !leverage) return result

  // Droite de levier, du taux sans risque jusqu'à un peu au-delà du risque le plus grand affiché
  const maxVol = Math.max(...assets.vol, tangent.vol) * 1.15
  const steps = 120
  const maxL = maxVol / tangent.vol
  for (let k = 0; k <= steps; k++) {
    const L = (maxL * k) / steps
    const point = { L, vol: L * tangent.vol, mean: leveredMean(tangent, L, riskFree, spread) }
    result.line.push(point)
    const onCurve = L > 1 ? frontierAt(curve, point.vol) : null
    point.under = onCurve !== null && point.mean < onCurve - 1e-6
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

  // Levier pour atteindre la volatilité des actions, puis pour égaler leur rendement
  const volL = stocks.vol / tangent.vol
  if (volL > 1) result.toStocksVol = { L: volL, vol: stocks.vol, mean: leveredMean(tangent, volL, riskFree, spread) }
  const cost = riskFree + spread
  if (tangent.mean > cost) {
    const retL = (stocks.mean - cost) / (tangent.mean - cost)
    if (retL > 1) result.toStocksReturn = { L: retL, vol: retL * tangent.vol, mean: stocks.mean }
  }
  return result
}
