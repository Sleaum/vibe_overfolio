<!--
  « Comment ça marche, page par page » : les quatre étapes, chacune avec un aperçu de la page du site où elle se fait
  (connexion, GoogleSheet, Tout actualiser, menus). Aperçus décoratifs (aria-hidden) : le texte de l'étape suffit.
  Données fictives (lib/sample.js).
-->
<template>
  <section aria-labelledby="titre-procedure" class="section-y">
    <div class="page-container">
      <h2 id="titre-procedure" class="max-w-2xl text-h2 text-ink">{{ t('home.procedure.title') }}</h2>
      <p class="mt-4 max-w-2xl text-lead text-ink-2">{{ t('home.procedure.lead') }}</p>

      <ol class="mt-14 grid grid-cols-1 gap-x-8 gap-y-14 md:grid-cols-2">
        <li v-for="(step, index) in STEPS" :key="step" class="flex flex-col">
          <div class="flex items-center gap-4">
            <span
              class="flex h-10 w-10 shrink-0 items-center justify-center rounded-full border border-accent text-lg font-bold text-accent"
              aria-hidden="true"
            >
              {{ index + 1 }}
            </span>
            <h3 class="text-h3 text-ink">{{ t(`home.procedure.${step}.title`) }}</h3>
          </div>
          <p class="mt-3 max-w-lg text-ink-2">{{ t(`home.procedure.${step}.text`) }}</p>

          <!-- Aperçu de la page -->
          <div class="mt-6 flex flex-1 flex-col overflow-hidden rounded-xl border border-line bg-paper shadow-soft" aria-hidden="true">
            <div class="flex items-center gap-2 border-b border-line bg-wash px-4 py-2 text-xs text-ink-3">
              <span class="h-2 w-2 rounded-full bg-line-strong"></span>
              <span class="h-2 w-2 rounded-full bg-line-strong"></span>
              <span class="h-2 w-2 rounded-full bg-line-strong"></span>
              <span class="ml-2 truncate">{{ PAGES[step] }}</span>
            </div>

            <!-- 1. Connexion -->
            <div v-if="step === 'login'" class="flex flex-1 items-center justify-center px-5 py-8">
              <div class="w-full max-w-xs rounded-lg border border-line p-5 text-center">
                <p class="font-semibold text-ink">{{ t('pages.login') }}</p>
                <p class="mt-1 text-xs text-ink-2">{{ t('login.lead') }}</p>
                <p class="mt-5 flex items-center justify-center gap-2 rounded-lg border border-line-strong px-3 py-2 text-sm font-semibold text-ink">
                  <span class="flex h-5 w-5 items-center justify-center rounded-full border border-line-strong text-xs font-bold text-accent">G</span>
                  {{ t('login.google') }}
                </p>
              </div>
            </div>

            <!-- 2. Mode de connexion de la page GoogleSheet -->
            <div v-else-if="step === 'connect'" class="space-y-3 p-5">
              <p class="text-xs font-semibold uppercase tracking-wide text-ink-2">{{ t('sheetSettings.method.legend') }}</p>
              <div
                v-for="(method, m) in ['public_link', 'google', 'excel']"
                :key="method"
                class="flex gap-3 rounded-lg border p-3"
                :class="m === 1 ? 'border-accent bg-accent-wash' : 'border-line-strong'"
              >
                <span class="mt-0.5 h-4 w-4 shrink-0 rounded-full border-2" :class="m === 1 ? 'border-accent bg-accent' : 'border-line-strong'"></span>
                <span>
                  <span class="block text-sm font-semibold text-ink">{{ t(`sheetSettings.method.${method}.title`) }}</span>
                  <span class="mt-0.5 block text-xs text-ink-2">{{ t(`sheetSettings.method.${method}.text`) }}</span>
                </span>
              </div>
              <p class="inline-block rounded-lg bg-accent px-3 py-1.5 text-sm font-semibold text-on-accent">{{ t('sheetSettings.google.choose') }}</p>
            </div>

            <!-- 3. Tables lues, et Tout actualiser -->
            <div v-else-if="step === 'sync'">
              <div class="flex items-center justify-between gap-3 border-b border-line px-4 py-3">
                <span class="rounded-lg border border-line-strong px-3 py-1.5 text-sm text-ink">portfolio</span>
                <span class="rounded-lg bg-accent px-3 py-1.5 text-sm font-semibold text-on-accent">{{ t('home.product.refreshAll') }}</span>
              </div>
              <table class="min-w-full border-collapse text-sm">
                <thead>
                  <tr class="bg-wash text-ink">
                    <th class="hidden whitespace-nowrap px-4 py-2 text-left font-semibold sm:table-cell">Asset</th>
                    <th class="whitespace-nowrap px-4 py-2 text-left font-semibold">Instrument</th>
                    <th class="px-4 py-2 text-right font-semibold">Assets Master Currency</th>
                  </tr>
                </thead>
                <tbody>
                  <tr v-for="row in rows" :key="row.instrument" class="border-t border-line text-ink-2">
                    <td class="hidden whitespace-nowrap px-4 py-2 sm:table-cell">{{ row.asset }}</td>
                    <td class="whitespace-nowrap px-4 py-2">{{ row.instrument }}</td>
                    <td class="whitespace-nowrap px-4 py-2 text-right tabular-nums">{{ row.amount }}</td>
                  </tr>
                </tbody>
              </table>
            </div>

            <!-- 4. Les menus de gauche de Charts, Simulation et Models, comme trois pages posées l'une sur l'autre -->
            <div v-else class="relative min-h-[22rem] flex-1 overflow-hidden bg-wash">
              <div
                v-for="(section, s) in SECTIONS"
                :key="section.name"
                class="absolute w-[10.5rem] rounded-lg border border-line bg-paper p-3 shadow-lift sm:w-48"
                :class="STACK[s]"
              >
                <p
                  v-if="section.toggle"
                  class="mb-3 flex rounded-lg border border-line-strong p-0.5 text-xs font-semibold text-ink-2"
                >
                  <span class="flex-1 rounded-md bg-accent px-2 py-1 text-center text-on-accent">{{ t('amounts.mode.gross') }}</span>
                  <span class="flex-1 px-2 py-1 text-center">{{ t('amounts.mode.net') }}</span>
                </p>
                <p class="px-2 text-[0.65rem] font-semibold uppercase tracking-wide text-ink-3">{{ section.name }}</p>
                <ul class="mt-2 space-y-0.5">
                  <li
                    v-for="(item, i) in section.items"
                    :key="item"
                    class="flex items-center gap-2 rounded-md px-2 py-1 text-xs"
                    :class="i === 0 ? 'bg-wash font-semibold text-ink' : 'text-ink-2'"
                  >
                    <span class="h-3.5 w-0.5 rounded-full" :class="i === 0 ? 'bg-accent' : 'bg-transparent'"></span>
                    <span class="flex-1">{{ item }}</span>
                    <span v-if="section.soon && i > 0" class="rounded border border-line px-1 text-[0.6rem] text-ink-3">{{ t('simulationLayout.soon') }}</span>
                  </li>
                </ul>
              </div>
            </div>
          </div>
        </li>
      </ol>
    </div>
  </section>
</template>

<script setup>
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'
import { formatCell } from '../../lib/format.js'
import { samplePortfolioRows } from '../../lib/sample.js'
import { MENU_NAMES } from '../../i18n/menu.js'

const { t, locale } = useI18n()

// Textes : rubrique home.procedure de i18n/*.json
const STEPS = ['login', 'connect', 'sync', 'explore']

// Adresse affichée dans la barre de chaque aperçu (étape 4 : les trois menus de gauche, superposés)
const PAGES = {
  login: '/newpage',
  connect: `/googlesheet · ${MENU_NAMES.sheet}`,
  sync: `/googlesheet · ${MENU_NAMES.sheet}`,
  explore: `${MENU_NAMES.charts} · ${MENU_NAMES.simulation} · ${MENU_NAMES.models}`,
}

// Position de chaque menu : décalé vers la droite et vers le bas, le suivant posé sur le précédent
const STACK = ['left-3 top-4 z-[1] sm:left-4', 'left-[6.5rem] top-10 z-[2] sm:left-[10.5rem]', 'left-[12.5rem] top-16 z-[3] sm:left-[20.5rem]']

const SECTIONS = [
  {
    name: MENU_NAMES.charts,
    toggle: true, // bouton Brut / Net en haut du menu
    items: ['flow', 'snapshot', 'performance', 'envelopes', 'strategy', 'volatility', 'budget'].map((key) => MENU_NAMES[key]),
  },
  {
    name: MENU_NAMES.simulation,
    soon: true, // méthodes à venir
    items: ['monteCarlo', 'backtest', 'stress', 'scenarios', 'parametric', 'bootstrap', 'regimes', 'macro'].map((key) => MENU_NAMES[key]),
  },
  { name: MENU_NAMES.models, toggle: true, items: [MENU_NAMES.target, MENU_NAMES.classic] },
]

const rows = computed(() => {
  void locale.value
  return samplePortfolioRows().map((row) => ({ ...row, amount: formatCell(row.amount) }))
})
</script>
