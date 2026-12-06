// Suivi des étapes de la page GoogleSheet › Connection (components/ConnectionSteps.vue, sous le menu de gauche de views/SheetLayout.vue) :
// 1. mode de connexion, 2. feuille choisie (ou fichier Excel importé), 3. onglets, 4. actualisation (onglets en base).
// Fonction pure : testable sans navigateur. Chaque étape est « done » (faite), « current » (la première pas faite) ou
// « todo » ; une étape n'est faite que si celles d'avant le sont.

/** Noms des étapes, dans l'ordre ; ancres des blocs de la page (id des sections). */
export const CONNECTION_STEPS = [
  { key: 'mode', anchor: 'etape-mode' },
  { key: 'file', anchor: 'etape-fichier' },
  { key: 'tabs', anchor: 'etape-onglets' },
  { key: 'refresh', anchor: 'etape-actualisation' },
]

/** Id de l'emplacement sous le menu de gauche de GoogleSheet (SheetLayout.vue) où la page Connection met le suivi. */
export const STEPS_SLOT = 'googlesheet-etapes'

/** Clé du titre d'une étape : l'étape 2 s'appelle « Fichier importé » en mode Excel. */
export function stepTitleKey(step) {
  if (step.key === 'file' && step.info?.method === 'excel') return 'connectionSteps.steps.fileExcel.title'
  return `connectionSteps.steps.${step.key}.title`
}

const time = (iso) => (iso ? Date.parse(iso) : NaN)

/**
 * options : { config, method, tabs, tables }
 * - config : paramètres renvoyés par GET /api/sheet-config/ ({ mode, values, excel, updated_at }) ou null ;
 * - method : mode choisi dans le formulaire (public_link, google, excel), même pas encore enregistré ;
 * - tabs : onglets à synchroniser ; tables : onglets en base ([{ name, row_count, synced_at }]).
 * Renvoie { steps: [{ key, anchor, status, info }], done, method } ; `info` sert au résumé de chaque étape :
 * mode, nom de la feuille ou du fichier, nombre d'onglets, date du dernier chargement.
 */
export function connectionSteps({ config, method, tabs = [], tables = [] }) {
  const saved = config?.mode && config.mode !== 'none' ? config.mode : null
  const chosen = method || saved
  const inBase = new Map(tables.map((table) => [table.name, table]))
  const synced = tabs.map((name) => inBase.get(name)?.synced_at).filter(Boolean)
  const lastSync = synced.length ? synced.reduce((a, b) => (time(a) > time(b) ? a : b)) : null
  const firstSync = synced.length ? synced.reduce((a, b) => (time(a) < time(b) ? a : b)) : null
  // Paramètres changés après la dernière lecture (autre feuille, autres onglets) : il faut actualiser
  const stale = !!config?.updated_at && !!firstSync && time(config.updated_at) > time(firstSync) + 1000

  const name = saved === 'excel' ? config?.excel?.name || config?.values?.doc_name : config?.values?.doc_name || config?.values?.sheet_id

  const checks = {
    mode: !!chosen,
    // La feuille enregistrée doit correspondre au mode choisi (passer du lien au fichier Excel : à refaire)
    file: !!saved && saved === chosen,
    tabs: tabs.length > 0,
    refresh: tabs.length > 0 && synced.length === tabs.length && !stale,
  }
  const info = {
    mode: { method: chosen },
    file: { method: chosen, name: name || '' },
    tabs: { count: tabs.length },
    refresh: { count: synced.length, total: tabs.length, date: lastSync },
  }

  let blocked = false
  const steps = CONNECTION_STEPS.map((step) => {
    const ok = !blocked && checks[step.key]
    const status = ok ? 'done' : blocked ? 'todo' : 'current'
    if (!ok) blocked = true
    return { ...step, status, info: info[step.key] }
  })
  return { steps, done: steps.filter((step) => step.status === 'done').length, method: chosen }
}
