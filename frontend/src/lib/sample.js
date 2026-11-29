// Données FICTIVES, uniquement pour les aperçus de la page de présentation.
// Rien ici ne vient de ta feuille : la page de vente ne doit jamais afficher tes vrais montants.

import { t } from '../i18n/index.js'
import { formatDateNumeric } from './format.js'

/** 25 relevés mensuels, de novembre 2024 à novembre 2026, au format de la table `history`. */
export function sampleHistory() {
  const wobble = [0, 1.2, -0.6, 1.9, 0.4, -1.4, 1.1, 0.8, -0.9, 1.6, 0.3, -0.5]
  const rows = []
  for (let i = 0; i < 25; i += 1) {
    const date = new Date(Date.UTC(2024, 10 + i, 1)).toISOString().slice(0, 10)
    rows.push({
      Date: date,
      'Assets Master Currency': Math.round(158_000 + i * 2_150 + wobble[i % wobble.length] * 1_600),
      'Liabilities Master Currency': Math.round(-41_500 + i * 480),
    })
  }
  return {
    name: 'history',
    columns: ['Date', 'Assets Master Currency', 'Liabilities Master Currency'],
    rows,
    synced_at: null,
  }
}

/** Types d'actifs d'un portefeuille imaginaire (valeurs en euros). */
export function sampleAssets() {
  return [
    { name: 'public equity', value: 87_000 },
    { name: 'real estate', value: 30_000 },
    { name: 'fiat', value: 24_000 },
    { name: 'crypto', value: 13_000 },
  ]
}

/** Lignes de l'aperçu de la table `portfolio`. */
export function samplePortfolioRows() {
  const date = formatDateNumeric('2026-11-14')
  return [
    { date, asset: 'public equity', instrument: t('home.sample.worldEtf'), amount: 52_000 },
    { date, asset: 'public equity', instrument: 'ETF S&P 500', amount: 35_000 },
    { date, asset: 'real estate', instrument: 'SCPI', amount: 30_000 },
    { date, asset: 'fiat', instrument: t('home.sample.savings'), amount: 24_000 },
    { date, asset: 'crypto', instrument: 'Bitcoin', amount: 13_000 },
  ]
}

// ---------- Vitrine des graphiques (components/landing/ChartsGallery.vue) ----------
// Tables au format de la feuille, lues par les vrais graphiques du site. Montants en euros ; la vitrine les convertit
// dans la devise d'affichage.

const MONTHS = 25 // de novembre 2024 à novembre 2026
const monthIso = (i) => new Date(Date.UTC(2024, 10 + i, 1)).toISOString().slice(0, 10)
const WOBBLE = [0, 1.2, -0.6, 1.9, 0.4, -1.4, 1.1, 0.8, -0.9, 1.6, 0.3, -0.5]

/** Table `history` détaillée par type d'actif : 25 relevés mensuels, quatre types. */
export function sampleAssetHistory() {
  // départ, versement mensuel, rendement mensuel, amplitude des à-coups
  const assets = [
    { asset: 'public equity', start: 62_000, monthly: 900, rate: 0.006, swing: 0.06 },
    { asset: 'real estate', start: 30_000, monthly: 0, rate: 0.002, swing: 0.003 },
    { asset: 'fiat', start: 22_000, monthly: 120, rate: 0.002, swing: 0 },
    { asset: 'crypto', start: 6_000, monthly: 150, rate: 0.012, swing: 0.25 },
  ]
  const rows = []
  for (const { asset, start, monthly, rate, swing } of assets) {
    let value = start
    for (let i = 0; i < MONTHS; i += 1) {
      if (i > 0) value = value * (1 + rate + (WOBBLE[(i + asset.length) % WOBBLE.length] / 1.9) * swing) + monthly
      rows.push({ Date: monthIso(i), Asset: asset, 'Assets Master Currency': Math.round(value) })
    }
  }
  return { name: 'history', columns: ['Date', 'Asset', 'Assets Master Currency'], rows, synced_at: null }
}

/** Table `inout` : versements mensuels (colonnes Date, In, Out), cohérents avec sampleAssetHistory. */
export function sampleInout() {
  const rows = []
  for (let i = 1; i < MONTHS; i += 1) rows.push({ Date: monthIso(i), In: 1_170, Out: 0 })
  return { name: 'inout', columns: ['Date', 'In', 'Out'], rows, synced_at: null }
}

/** Table `portfolio` avec ses enveloppes (Envelope) et le détail des placements (Sub Asset). */
export function sampleEnvelopes() {
  const date = '2026-11-01'
  const line = (envelope, asset, sub, instrument, amount) => ({
    Date: date,
    Envelope: envelope,
    Asset: asset,
    'Sub Asset': sub,
    Instrument: instrument,
    'Assets Master Currency': amount,
  })
  const rows = [
    line('PEA', 'public equity', 'ETF', t('home.sample.worldEtf'), 38_000),
    line('PEA', 'public equity', 'Stocks', 'Air Liquide', 9_000),
    line('CTO', 'public equity', 'ETF', 'ETF S&P 500', 21_000),
    line('CTO', 'public equity', 'Stocks', 'Apple', 6_000),
    line(t('home.sample.lifeInsurance'), 'public equity', 'Funds', t('home.sample.fund'), 14_000),
    line(t('home.sample.lifeInsurance'), 'public equity', 'ETF', 'ETF Europe', 8_000),
  ]
  return {
    name: 'portfolio',
    columns: ['Date', 'Envelope', 'Asset', 'Sub Asset', 'Instrument', 'Assets Master Currency'],
    rows,
    synced_at: null,
  }
}

/** Table `budget` : d'où vient l'argent du mois et où il va (colonnes Source, Destination, Value). */
export function sampleBudget() {
  const [salary, other, budget, housing, living, leisure, saving, etf, savings] = [
    t('home.sample.salary'),
    t('home.sample.otherIncome'),
    t('home.sample.budget'),
    t('home.sample.housing'),
    t('home.sample.living'),
    t('home.sample.leisure'),
    t('home.sample.saving'),
    t('home.sample.etf'),
    t('home.sample.savings'),
  ]
  const rows = [
    [salary, budget, 3_400],
    [other, budget, 350],
    [budget, housing, 1_150],
    [budget, living, 850],
    [budget, leisure, 580],
    [budget, saving, 1_170],
    [saving, etf, 900],
    [saving, savings, 270],
  ].map(([Source, Destination, Value]) => ({ Source, Destination, Value: Number(Value) }))
  return { name: 'budget', columns: ['Source', 'Destination', 'Value'], rows, synced_at: null }
}

/**
 * Éventail de la Simulation, sur 20 ans : [{ label, values: [p10, p25, p50, p75, p90] }] et l'objectif.
 * Calcul simple (rendement moyen, écart qui s'ouvre avec le temps), pas un vrai tirage : c'est un aperçu.
 */
export function sampleFan() {
  const start = 2026
  const points = []
  let median = 164_000
  for (let y = 0; y <= 20; y += 1) {
    if (y > 0) median = median * 1.045 + 14_000
    const spread = 0.11 * Math.sqrt(y)
    const values = [-1.28, -0.67, 0, 0.67, 1.28].map((z) => median * Math.exp(z * spread))
    points.push({ label: String(start + y), values })
  }
  return { points, goal: { label: String(start + 15), amount: 650_000 } }
}
