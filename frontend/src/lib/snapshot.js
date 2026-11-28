// Page « Portfolio Snapshot » : un instantané du patrimoine, calculé à partir de la table `portfolio`
// (positions actuelles) et, pour le point de départ des variations de l'année et du mois, de la table `history` ;
// la variation sur 24 h part du total de portfolio gardé par le serveur la veille (`previous_day`).
// Fonctions pures : testables sans navigateur. Seules Asset et Assets Master Currency sont obligatoires ;
// les autres découpages (sous-type, instrument, enveloppe, courtier, zone) n'apparaissent que si la colonne existe.

import { findColumn, latestDate, requireColumns, rowsOf, splitBy, toLabel } from './aggregate.js'
import { amountTable, amountTotals } from './amounts.js'
import { assetParts } from './charts/assetDonut.js'
import { splitGoals } from './charts/flowTrend.js'
import { capitalize, formatAmount, percent, percentPrecise } from './format.js'
import { ASSET_ORDER, CONTEXT, assignAssetColors } from './palette.js'
import { t } from '../i18n/index.js'

/** Découpages proposés pour chaque type d'actif, avec les noms de colonnes acceptés (le premier est celui affiché en cas d'erreur). */
export const DIMENSIONS = [
  { key: 'sub', get label() { return t('snapshot.dims.sub') }, names: ['Sub Asset', 'Sub-Asset', 'SubAsset', 'Sous-type', 'Sous type'] },
  { key: 'instrument', get label() { return t('snapshot.dims.instrument') }, names: ['Instrument'] },
  { key: 'envelope', get label() { return t('snapshot.dims.envelope') }, names: ['Envelope', 'Enveloppe', 'Account', 'Compte', 'Wrapper'] },
  { key: 'broker', get label() { return t('snapshot.dims.broker') }, names: ['Broker', 'Courtier'] },
  { key: 'area', get label() { return t('snapshot.dims.area') }, names: ['Area', 'Zone', 'Region', 'Région'] },
]

const MAX_ITEMS = 6 // au-delà, le reste est regroupé en « Autres »

/** 0.1489 -> "+14,89 %" ; le signe est toujours écrit pour ne pas dépendre de la couleur. */
export function signedPercent2(fraction) {
  const text = percentPrecise(Math.abs(fraction))
  if (fraction > 0) return `+${text}`
  return fraction < 0 ? `-${text}` : text
}

/**
 * Variation du patrimoine depuis le début de l'année et du mois.
 * Point d'arrivée : le patrimoine d'aujourd'hui (`currentTotal`, table `portfolio`) à la date des positions `asOfIso`.
 * Point de départ, d'après `history` (total des actifs par date) : le dernier relevé avant le 1er du mois / de l'année
 * de la date des positions, sinon le premier relevé de la période (avant la date des positions). Les objectifs (lignes
 * sans Asset ni Instrument) ne sont pas des relevés : ils sont écartés, comme sur le graphique de tendance de Flow.
 * La variation inclut les versements et retraits : ce n'est pas un rendement de placement.
 * Renvoie { year, month } ; chaque valeur est { fraction, since } ou null si on ne peut pas la calculer.
 */
export function periodChanges(history, asOfIso, currentTotal) {
  const none = { year: null, month: null }
  if (!asOfIso || !Number.isFinite(currentTotal)) return none
  try {
    const cols = requireColumns(history, { date: ['Date'], value: ['Assets Master Currency'] })
    const labels = [findColumn(history.columns, ['Asset']), findColumn(history.columns, ['Instrument'])].filter(Boolean)
    const { totals } = splitGoals(rowsOf(history), cols.date, cols.value, labels)
    const dates = [...totals.keys()].filter((iso) => iso < asOfIso).sort()
    if (!dates.length) return none

    const change = (periodStart) => {
      const before = dates.filter((iso) => iso < periodStart)
      const reference = before.length ? before[before.length - 1] : dates.find((iso) => iso >= periodStart)
      if (!reference) return null
      const base = totals.get(reference)
      if (!(base > 0)) return null
      return { fraction: (currentTotal - base) / base, since: reference }
    }

    return { year: change(`${asOfIso.slice(0, 4)}-01-01`), month: change(`${asOfIso.slice(0, 7)}-01`) }
  } catch {
    return none // pas d'historique exploitable : les deux variations restent « – », la page s'affiche quand même
  }
}

/**
 * Variation sur 24 h : le patrimoine d'aujourd'hui (`currentTotal`) comparé au total de portfolio gardé par le serveur
 * le jour précédent (`previous` = champ `previous_day` de la table portfolio : { date, assets, liabilities }, déjà
 * dans la devise d'affichage). Renvoie { fraction, since } ou null (premier jour, taux manquant…).
 */
export function dayChange(previous, mode, currentTotal) {
  if (!previous || !Number.isFinite(currentTotal)) return null
  const base = mode === 'net' ? previous.assets + previous.liabilities : previous.assets
  if (!(base > 0)) return null
  return { fraction: (currentTotal - base) / base, since: previous.date }
}

/** Montants d'un découpage : les 6 plus gros, le reste en « Autres », avec la part de chacun dans `total`. */
function topItems(rows, column, valueColumn, total) {
  const { entries } = splitBy(rows, column, valueColumn)
  const shown = entries.slice(0, MAX_ITEMS)
  const rest = entries.slice(MAX_ITEMS)
  const items = shown.map((entry) => ({ name: entry.name, value: entry.value, share: entry.value / total }))
  if (rest.length) {
    const value = rest.reduce((sum, entry) => sum + entry.value, 0)
    items.push({ name: t('data.othersCount', { count: rest.length }), value, share: value / total })
  }
  return items
}

/**
 * Construit tout ce qu'affiche la page.
 * @param portfolio table `portfolio` de l'API
 * @param history   table `history` (ou null) : sert seulement aux variations de l'année et du mois
 * @param today     "AAAA-MM-JJ" : date de référence si la table n'a pas de colonne Date
 * @param mode      'gross' ou 'net' (bouton Brut / Net de Charts, lib/amounts.js) : montants de l'anneau, du détail
 *                  par type et des variations (année, mois, 24 h).
 */
export function buildSnapshot(portfolio, history = null, today = new Date().toISOString().slice(0, 10), mode = 'gross') {
  const cols = requireColumns(portfolio, { asset: ['Asset'], value: ['Assets Master Currency'] })
  const rows = rowsOf(amountTable(portfolio, mode))

  // `total` : somme des types affichés (brut, ou net sans les types négatifs) ; base des parts
  const { entries, total } = splitBy(rows, cols.asset, cols.value)
  if (!entries.length) return { empty: t('errors.noPositive', { table: 'portfolio' }) }

  // Brut et net d'aujourd'hui (dettes = montants négatifs ; net = actifs + dettes) : point d'arrivée des variations
  const { assets: gross, debts: liabilities } = amountTotals(portfolio)
  const net = gross + liabilities

  // Tes dettes (mode Brut) : par instrument, en positif, avec leur part du total des dettes
  const debtColumn = findColumn(portfolio.columns, ['Instrument']) ?? cols.asset
  const debts = mode === 'gross' && liabilities < 0 ? topItems(rowsOf(amountTable(portfolio, 'debt')), debtColumn, cols.value, -liabilities) : []

  const dateColumn = findColumn(portfolio.columns, ['Date'])
  const asOf = (dateColumn && latestDate(rows, dateColumn)) || today

  // Anneau des types d'actifs (mêmes couleurs que partout sur le site)
  const parts = assetParts(entries, total)
  const byValue = [...parts].sort((a, b) => b.value - a.value)

  // Un bloc par type d'actif, dans l'ordre fixe des couleurs ; les types hors liste à la suite
  const dimensions = DIMENSIONS.map((dim) => ({ ...dim, column: findColumn(portfolio.columns, dim.names) })).filter(
    (dim) => dim.column,
  )
  const { colors } = assignAssetColors(entries.map((entry) => entry.name))
  const rank = (name) => {
    const slot = colors.get(name)?.slot ?? -1
    return slot >= 0 ? slot : 99
  }
  // Détail d'un type : toujours de quoi il est fait (ses actifs, en brut). En net, un prêt est un instrument à part :
  // retiré du détail, il en fausserait les parts ; l'en-tête du type donne son montant net et ses dettes (`debts`).
  const grossRows = mode === 'gross' ? rows : rowsOf(amountTable(portfolio, 'gross'))
  const types = [...entries]
    .sort((a, b) => rank(a.name) - rank(b.name) || b.value - a.value)
    .map((entry) => {
      const mine = grossRows.filter((row) => toLabel(row[cols.asset]).toLowerCase() === entry.name.toLowerCase())
      const assets = mine.reduce((sum, row) => sum + Math.max(Number(row[cols.value]) || 0, 0), 0)
      return {
        name: capitalize(entry.name),
        color: colors.get(entry.name)?.color ?? CONTEXT,
        value: entry.value,
        share: entry.value / total,
        debts: Math.max(assets - entry.value, 0), // dettes retirées du type (mode net), 0 en brut
        dimensions: dimensions
          .map((dim) => ({ key: dim.key, label: dim.label, items: topItems(mine, dim.column, cols.value, assets) }))
          .filter((dim) => dim.items.length),
      }
    })

  // Types habituels sans aucune ligne (le type « depreciating » n'est pas listé quand il est absent)
  const present = new Set(entries.map((entry) => entry.name.toLowerCase()))
  const missing = ASSET_ORDER.filter((name) => name !== 'depreciating' && !present.has(name)).map(capitalize)

  return {
    asOf,
    mode,
    total,
    gross,
    net,
    liabilities,
    debts,
    parts,
    legend: byValue.map((part) => ({
      name: part.name,
      color: part.color,
      amount: formatAmount(part.value),
      share: percent(part.share),
    })),
    changes: {
      ...(history ? periodChanges(amountTable(history, mode), asOf, mode === 'net' ? net : gross) : { year: null, month: null }),
      day: dayChange(portfolio.previous_day, mode, mode === 'net' ? net : gross),
    },
    types,
    missing,
    usedColumns: dimensions.map((dim) => t('snapshot.usedColumn', { label: dim.label, column: dim.column })),
    missingDimensions: DIMENSIONS.filter((dim) => !dimensions.some((d) => d.key === dim.key)).map((dim) => dim.label),
  }
}
