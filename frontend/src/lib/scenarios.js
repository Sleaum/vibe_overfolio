// Page Scenarios de la rubrique Simulation (/simulation/scenarios) : trois projections sans hasard (pessimiste,
// centrale, optimiste) jusqu'à ton objectif, avec un rendement fixe par classe d'actifs. Fonctions pures.
//
// Rendements proposés, par classe d'actifs (série historique de CLASS_SERIES, lib/backtest.js ; Damodaran, 1928-2025) :
// - central : le rendement annualisé de la série sur toute la période ;
// - pessimiste et optimiste : les 10 % les moins bons et les 10 % les meilleurs des rendements annualisés sur toutes
//   les périodes de même durée que ton horizon (entre 5 et 30 ans) : 10e et 90e centiles.
// Chaque rendement se modifie à la main. Le rendement du portefeuille est la moyenne pondérée de ceux des classes
// (rééquilibrage annuel, lib/projection.js).

import { CLASS_SERIES } from './backtest.js'
import { annualized, projectPath, quantile, rollingAnnualized } from './projection.js'

export const SCENARIOS = ['pessimistic', 'central', 'optimistic']

/** Durée des périodes historiques comparées à ton horizon : entre 5 et 30 ans. */
export const windowYears = (months) => Math.min(30, Math.max(5, Math.round(months / 12)))

/** Rendements proposés d'une série : { pessimistic, central, optimistic } (fractions). */
export function seriesDefaults(series, years) {
  const rolling = rollingAnnualized(series, years)
  return { pessimistic: quantile(rolling, 0.1), central: annualized(series), optimistic: quantile(rolling, 0.9) }
}

/** Rendements proposés pour chaque classe d'actifs, en % à une décimale : { scenario: { classe: % } }. */
export function defaultReturns(classes, years) {
  const out = Object.fromEntries(SCENARIOS.map((scenario) => [scenario, {}]))
  for (const cls of classes) {
    const values = seriesDefaults(CLASS_SERIES[cls].series, years)
    for (const scenario of SCENARIOS) out[scenario][cls] = Math.round(values[scenario] * 1000) / 10
  }
  return out
}

/** Rendement annuel du portefeuille testé dans un scénario : moyenne des rendements des classes (fractions). */
export function scenarioReturn(tested, returnOf) {
  return tested.classes.reduce((sum, row) => sum + row.share * returnOf(row.cls), 0)
}

/**
 * Les trois scénarios : [{ key, rate, checkpoints: [{ month, value }], reached (mois ou null), final }].
 * `returnOf(scenario, cls)` : rendement retenu (fraction).
 */
export function runScenarios(tested, returnOf, { start, contribution, months, goal }) {
  return SCENARIOS.map((key) => {
    const rate = scenarioReturn(tested, (cls) => returnOf(key, cls))
    return { key, rate, ...projectPath(() => rate, { start, contribution, months, goal }) }
  })
}
