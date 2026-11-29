import { createRouter, createWebHistory, type RouteLocationNormalized, type RouteRecordRaw } from 'vue-router'
import { onLocaleChange, t } from '../i18n/index.js'
// La page d'accueil est chargée tout de suite ; les autres pages sont chargées à la demande (bundle d'entrée plus léger,
// et ECharts n'est téléchargé que lorsqu'on ouvre une page de graphiques).
import HeroSection from '../views/HeroSection.vue'
import { UPCOMING_METHODS } from '../lib/simulationMenu.js'
import { LEGACY_PAGES, legacyChartSlug } from './legacyPaths.js'
import { LOGIN_PATH, session, sessionReady } from '../lib/auth.js'

// Adresses : le nom anglais du menu, en minuscules, sous sa rubrique (convention et anciennes adresses : legacyPaths.js)

const routes: RouteRecordRaw[] = [
  { path: '/', name: 'Home', component: HeroSection, meta: { titleKey: 'pages.home' } },
  { path: '/newpage', name: 'NewPage', component: () => import('../views/NewPage.vue'), meta: { titleKey: 'pages.login' } },
  {
    path: '/googlesheet',
    name: 'SheetPage',
    component: () => import('../views/SourcePage.vue'),
    meta: { titleKey: 'pages.sheet' },
  },
  {
    // Rubrique Charts : menu à gauche, page choisie à droite (GraphiquesLayout.vue) ; /charts ouvre Flow.
    // Pages qui réunissent plusieurs graphiques, puis la page d'un graphique seul (/charts/<slug>).
    path: '/charts',
    component: () => import('../views/GraphiquesLayout.vue'),
    children: [
      { path: '', name: 'EchartPage', redirect: '/charts/flow' },
      { path: 'flow', name: 'PortfolioFlow', component: () => import('../views/PortfolioFlowPage.vue'), meta: { titleKey: 'pages.flow' } },
      { path: 'snapshot', name: 'PortfolioSnapshot', component: () => import('../views/SnapshotPage.vue'), meta: { titleKey: 'pages.snapshot' } },
      { path: 'performance', name: 'Performance', component: () => import('../views/PerformancePage.vue'), meta: { titleKey: 'pages.performance' } },
      { path: 'strategy', name: 'Strategy', component: () => import('../views/StrategyPage.vue'), meta: { titleKey: 'pages.strategy' } },
      { path: 'envelopes', name: 'Envelopes', component: () => import('../views/EnvelopesPage.vue'), meta: { titleKey: 'pages.envelopes' } },
      { path: 'volatility', name: 'Volatility', component: () => import('../views/VolatilityPage.vue'), meta: { titleKey: 'pages.volatility' } },
      // Pas de meta.titleKey : la page du graphique donne elle-même son titre
      { path: ':slug', name: 'ChartPage', component: () => import('../views/GraphiquePage.vue') },
    ],
  },
  {
    // Rubrique Simulation : menu des méthodes à gauche (SimulationLayout.vue, lib/simulationMenu.js) ; /simulation ouvre
    // Monte Carlo. Les méthodes encore en préparation ont une page de présentation (SimulationMethodPage.vue).
    path: '/simulation',
    component: () => import('../views/SimulationLayout.vue'),
    children: [
      { path: '', name: 'Simulation', component: () => import('../views/SimulationMonteCarloPage.vue'), meta: { titleKey: 'pages.monteCarlo' } },
      ...UPCOMING_METHODS.map((item) => ({
        path: item.to.replace('/simulation/', ''),
        name: `Simulation-${item.key}`,
        component: () => import('../views/SimulationMethodPage.vue'),
        meta: { titleKey: `simMethods.${item.key}.title`, method: item.key },
      })),
    ],
  },
  {
    // Rubrique Models : menu à gauche (ModelsLayout.vue), Classic (/models, les portefeuilles modèles) et
    // Target (/models/target, ta répartition cible et le plan pour l'atteindre)
    path: '/models',
    component: () => import('../views/ModelsLayout.vue'),
    children: [
      { path: '', name: 'Models', component: () => import('../views/ModelsClassicPage.vue'), meta: { titleKey: 'pages.models' } },
      { path: 'target', name: 'ModelsTarget', component: () => import('../views/ModelsTargetPage.vue'), meta: { titleKey: 'pages.modelsTarget' } },
    ],
  },
  // Anciennes adresses : la même page à sa nouvelle adresse, avec sa requête et son ancre
  ...Object.entries(LEGACY_PAGES).map(([from, to]): RouteRecordRaw => ({
    path: from,
    redirect: (route) => ({ path: to, query: route.query, hash: route.hash }),
  })),
  {
    path: '/graphiques/:slug',
    redirect: (route) => ({ path: `/charts/${legacyChartSlug(String(route.params.slug))}`, query: route.query, hash: route.hash }),
  },
  {
    path: '/:pathMatch(.*)*',
    name: 'NotFound',
    component: () => import('../views/NotFoundPage.vue'),
    meta: { titleKey: 'pages.notFound' },
  },
]

const router = createRouter({
  history: createWebHistory(),
  routes,
  scrollBehavior(to, from, savedPosition) {
    if (savedPosition) return savedPosition // retour arrière : on retrouve sa place

    const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches
    // Ancre (#section) : on s'arrête sous l'en-tête fixe de 64 px
    if (to.hash) return { el: to.hash, top: 88, behavior: reduceMotion ? 'auto' : 'smooth' }

    // Même page, seule la requête change (/googlesheet?onglet=…) : on ne remonte pas
    if (to.path === from.path) return false

    return { top: 0 }
  },
})

// Titre de l'onglet : meta.titleKey (clé de i18n/*.json), traduit dans la langue active et refait quand elle change
// Pages ouvertes sans session : la présentation (page d'arrivée, données fictives, aucun appel à l'API) et la
// connexion. Toute autre page renvoie vers la connexion, qui ramène ensuite sur la page demandée (?next=).
// Le serveur refuse de toute façon l'API sans session (401).
const PUBLIC_PATHS = new Set(['/', LOGIN_PATH])

router.beforeEach(async (to) => {
  if (PUBLIC_PATHS.has(to.path)) return true
  await sessionReady()
  if (session.authenticated) return true
  return { path: LOGIN_PATH, query: { next: to.fullPath } }
})

function setTitle(route: RouteLocationNormalized) {
  const key = route.meta.titleKey
  if (typeof key === 'string') document.title = `${t(key)} | Overfolio`
}
router.afterEach(setTitle)
onLocaleChange(() => setTitle(router.currentRoute.value))

export default router
