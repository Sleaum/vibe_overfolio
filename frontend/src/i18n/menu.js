// Noms des menus : toujours en anglais, quelle que soit la langue du site (choix du projet).
// Ils ne sont donc pas dans fr.json / en.json / th.json. Tout le reste de l'interface est traduit,
// y compris les titres des pages et les phrases qui renvoient à ces menus (qui reprennent ces noms tels quels).

export const MENU_NAMES = {
  // En-tête et pied de page
  sheet: 'GoogleSheet',
  charts: 'Charts',
  simulation: 'Simulation',
  models: 'Models',
  // Menu de la rubrique GoogleSheet (SheetLayout.vue)
  tutorial: 'Tutorial',
  connection: 'Connection',
  // Menu de la rubrique Simulation (SimulationLayout.vue, lib/simulationMenu.js)
  monteCarlo: 'Monte Carlo',
  backtest: 'Backtesting',
  stress: 'Stress testing',
  scenarios: 'Scenarios',
  parametric: 'Parametric',
  bootstrap: 'Bootstrap',
  regimes: 'Regimes',
  macro: 'Macro factors',
  // Menu de la rubrique Models (ModelsLayout.vue)
  target: 'Target',
  classic: 'Classic',
  // Menu de la rubrique Charts (GraphiquesLayout.vue, lib/charts/index.js)
  flow: 'Flow',
  snapshot: 'Snapshot',
  performance: 'Performance',
  envelopes: 'Envelopes',
  strategy: 'Strategy',
  volatility: 'Volatility',
  budget: 'Budget',
  // Menu du compte, propriétaire seulement (AccountMenu.vue, page /owner)
  owner: 'Admin',
}
