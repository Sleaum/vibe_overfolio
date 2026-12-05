// Portefeuille à tester des méthodes de la rubrique Simulation (Backtesting, Stress testing) : ta répartition
// d'aujourd'hui (table portfolio, actifs bruts, rangés par classe d'actifs comme dans Models > Target), ta cible de
// Models > Target, ou un portefeuille modèle de Models > Classic. Le choix (`source`) appartient à la page, qui le
// garde dans sa préférence ; ce module dit ce qui est testé, ou pourquoi ce n'est pas possible.
//
//   const tested = useTestedPortfolio(() => prefs.source)
//   const tested = useTestedPortfolio(() => prefs.source, () => amountMode.value)   // ta répartition en brut ou en net
//                  (Models > Target : bouton Brut / Net du menu ; Simulation : toujours en brut)
//   tested.state   { status: 'loading' | 'unavailable' | 'ready', message, link, testable }
//                  testable : partie testable de la répartition (testable() de lib/backtest.js)
//   tested.name    nom court du portefeuille (« Ton portefeuille », « Ta cible », nom du modèle)
//   tested.hint    phrase d'aide sous le choix
//   tested.portfolio  table portfolio (useTable) : les pages qui projettent ton patrimoine la relisent
//   tested.amount  montant testé, dans la devise d'affichage : ton patrimoine brut d'aujourd'hui (feuille), sans la
//                  part écartée faute d'historique ; null tant que la feuille n'est pas lue (ou si elle est illisible)

import { computed } from 'vue'
import { t } from '../i18n/index.js'
import { MODEL_CHOICES, sheetClasses, targetClasses, testable } from '../lib/backtest.js'
import { modelTarget } from '../lib/modelTarget.js'
import { currentAmounts } from '../lib/target.js'
import { useTable } from './useTable.js'

/** Choix possibles, dans l'ordre de la liste. */
export const PORTFOLIO_SOURCES = ['today', 'target', ...MODEL_CHOICES.map((model) => `model:${model.key}`)]

/** Portefeuille proposé quand celui choisi ne peut pas être testé. */
export const FALLBACK_SOURCE = 'model:sixtyForty'

const SHEET_LINK = () => ({ to: '/googlesheet', label: t('chartUi.openSheet') })

export function useTestedPortfolio(source, mode = () => 'gross') {
  // Lue aussi pour une cible ou un modèle : c'est elle qui donne les montants
  const portfolio = useTable('portfolio')
  const current = computed(() => currentAmounts(portfolio.data.value, 'classes', mode()))
  const model = computed(() => MODEL_CHOICES.find((choice) => `model:${choice.key}` === source()) ?? null)

  const name = computed(() => {
    if (source() === 'today') return t('testedPortfolio.source.todayShort')
    if (source() === 'target') return t('testedPortfolio.source.targetShort')
    return model.value?.name ?? ''
  })

  const hint = computed(() => {
    if (source() === 'today') return mode() === 'net' ? t('testedPortfolio.source.todayHintNet') : t('testedPortfolio.source.todayHint')
    if (source() === 'target') return t('testedPortfolio.source.targetHint')
    return t('testedPortfolio.source.modelHint')
  })

  const state = computed(() => {
    let classes = null
    if (source() === 'today') {
      if (!portfolio.data.value && !portfolio.error.value) return { status: 'loading' }
      if (portfolio.error.value) {
        return { status: 'unavailable', message: t('testedPortfolio.unavailable.sheet', { message: portfolio.error.value.message }), link: SHEET_LINK() }
      }
      classes = sheetClasses(portfolio.data.value, mode())
      if (!classes) return { status: 'unavailable', message: t('testedPortfolio.unavailable.sheetEmpty'), link: SHEET_LINK() }
    } else if (source() === 'target') {
      classes = targetClasses(modelTarget.value)
      if (!classes) {
        return {
          status: 'unavailable',
          message: t('testedPortfolio.unavailable.target'),
          link: { to: '/models/target', label: t('testedPortfolio.unavailable.openTarget') },
        }
      }
    } else {
      classes = model.value?.classes ?? null
    }
    const tested = testable(classes)
    if (!tested) return { status: 'unavailable', message: t('testedPortfolio.unavailable.nothing'), link: null }
    return { status: 'ready', testable: tested }
  })

  const amount = computed(() => {
    if (state.value.status !== 'ready' || !current.value) return null
    return current.value.total * (1 - state.value.testable.excluded)
  })

  return { state, name, hint, amount, portfolio }
}
