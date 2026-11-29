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
// Taux d'exemple pour « Patrimoine par devise » (unités pour 1 euro)
const SAMPLE_RATES = { USD: 1.08, CHF: 0.94 }

/**
 * Placements d'un portefeuille imaginaire. price : prix de départ ; drift : hausse moyenne par mois ; swing : ampleur
 * des à-coups ; buy : parts achetées chaque mois (versements) ; area : pays ou zone (carte du monde de Strategy).
 */
function sampleLines() {
  const lifeInsurance = t('home.sample.lifeInsurance')
  const equity = (instrument, sub, envelope, area, quantity, price, drift, swing, buy = 0) => ({
    instrument, asset: 'public equity', sub, envelope, area, quantity, price, drift, swing, buy,
  })
  return [
    equity('ETF MSCI World', 'ETF', 'PEA', 'World', 260, 95, 0.008, 0.035, 6),
    equity('ETF S&P 500', 'ETF', 'CTO', 'USA', 40, 480, 0.01, 0.04, 1),
    equity('Apple', 'Stocks', 'CTO', 'USA', 30, 200, 0.012, 0.07),
    equity('Microsoft', 'Stocks', 'CTO', 'USA', 12, 390, 0.011, 0.06),
    equity('ASML', 'Stocks', 'PEA', 'Netherlands', 6, 680, 0.006, 0.09),
    equity('Air Liquide', 'Stocks', 'PEA', 'France', 30, 165, 0.005, 0.04),
    equity('LVMH', 'Stocks', 'PEA', 'France', 7, 690, -0.006, 0.07),
    equity('Toyota', 'Stocks', 'CTO', 'Japan', 160, 17, 0.004, 0.05),
    equity('TSMC', 'Stocks', 'CTO', 'Taiwan', 25, 150, 0.018, 0.08),
    equity('Nestlé', 'Stocks', 'CTO', 'Switzerland', 35, 95, -0.004, 0.03),
    equity(t('home.sample.fund'), 'Funds', lifeInsurance, 'Europe', 110, 130, 0.006, 0.03),
    { instrument: 'SCPI', asset: 'real estate', sub: 'SCPI', envelope: lifeInsurance, area: 'France', quantity: 120, price: 250, drift: 0.002, swing: 0.002, buy: 0 },
    { instrument: t('home.sample.savings'), asset: 'fiat', sub: 'Cash', envelope: '', area: 'France', quantity: 18_000, price: 1, drift: 0.0025, swing: 0, buy: 120 },
    { instrument: 'Bitcoin', asset: 'crypto', sub: 'Bitcoin', envelope: '', area: '', quantity: 0.12, price: 62_000, drift: 0.02, swing: 0.2, buy: 0 },
  ]
}

/**
 * Tables `history` (un relevé par mois et par placement, avec ses parts), `portfolio` (positions du dernier relevé)
 * et `inout` (versements : parts achetées chaque mois). Mêmes noms de colonnes que la feuille.
 */
export function samplePositions() {
  const lines = sampleLines()
  const history = []
  const flows = new Map()
  const last = new Map()
  lines.forEach((line, n) => {
    let { price, quantity } = line
    for (let i = 0; i < MONTHS; i += 1) {
      if (i > 0) {
        price *= 1 + line.drift + (WOBBLE[(i + n) % WOBBLE.length] / 1.9) * line.swing
        if (line.buy) {
          quantity += line.buy
          flows.set(i, (flows.get(i) ?? 0) + line.buy * price)
        }
      }
      const value = Math.round(quantity * price)
      const row = {
        Date: monthIso(i),
        Asset: line.asset,
        'Sub Asset': line.sub,
        Envelope: line.envelope,
        Instrument: line.instrument,
        Area: line.area,
        Quantity: Math.round(quantity * 1000) / 1000,
        'Assets Master Currency': value,
        EUR: value,
        USD: Math.round(value * SAMPLE_RATES.USD),
        CHF: Math.round(value * SAMPLE_RATES.CHF),
      }
      history.push(row)
      last.set(line.instrument, row)
    }
  })
  const columns = ['Date', 'Asset', 'Sub Asset', 'Envelope', 'Instrument', 'Area', 'Quantity', 'Assets Master Currency']
  const amounts = { EUR: 'amount', USD: 'amount', CHF: 'amount' }
  return {
    history: { name: 'history', columns: [...columns, 'EUR', 'USD', 'CHF'], rows: history, types: amounts, synced_at: null },
    portfolio: { name: 'portfolio', columns, rows: [...last.values()], synced_at: null },
    inout: {
      name: 'inout',
      columns: ['Date', 'In', 'Out'],
      rows: [...flows.entries()].map(([i, amount]) => ({ Date: monthIso(i), In: Math.round(amount), Out: 0 })),
      synced_at: null,
    },
  }
}

/**
 * Table `budget` : d'où vient l'argent du mois et où il va, sur trois niveaux (revenus → budget → postes → détail).
 * Structure d'un vrai budget de famille, montants arrondis (colonnes Source, Destination, Value).
 */
export function sampleBudget() {
  const n = (key) => t(`home.sample.budgetFlow.${key}`)
  const rows = [
    ['salary1', 'budget', 3_500],
    ['salary2', 'budget', 1_300],
    ['familyAllowance', 'budget', 140],
    ['mealVouchers', 'budget', 70],
    ['budget', 'saving', 1_900],
    ['budget', 'housing', 1_070],
    ['budget', 'food', 1_300],
    ['budget', 'children', 320],
    ['budget', 'transport', 420],
    ['saving', 'investing', 1_720],
    ['saving', 'holidays', 180],
    ['housing', 'mortgage', 670],
    ['housing', 'propertyTax', 180],
    ['housing', 'heating', 90],
    ['housing', 'electricity', 70],
    ['housing', 'internet', 30],
    ['housing', 'homeInsurance', 30],
    ['food', 'groceries', 1_080],
    ['food', 'lunch', 130],
    ['food', 'cash', 90],
    ['children', 'nursery', 180],
    ['children', 'afterSchool', 140],
    ['transport', 'carLoan', 180],
    ['transport', 'fuel', 180],
    ['transport', 'carInsurance', 60],
  ].map(([source, target, value]) => ({ Source: n(source), Destination: n(target), Value: value }))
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
