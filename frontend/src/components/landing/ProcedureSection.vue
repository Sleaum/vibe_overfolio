<!--
  « Comment ça marche » : les quatre étapes, en texte seulement (connexion, GoogleSheet, Tout actualiser, explorer).
  Étapes 3 et 4 : ce qui s'essaie sans abonnement, avec un compte connecté (lib/access.js : rubrique GoogleSheet
  ouverte aux membres) : charger ses données pour vérifier que tout fonctionne (lien vers Connection), puis la page Demo (DEMO_PATH), où
  chaque type de graphique se voit avec des profils types.
-->
<template>
  <section aria-labelledby="titre-procedure" class="section-y">
    <div class="page-container">
      <h2 id="titre-procedure" class="max-w-2xl text-h2 text-ink">{{ t('home.procedure.title') }}</h2>
      <p class="mt-4 max-w-2xl text-lead text-ink-2">{{ t('home.procedure.lead') }}</p>

      <ol class="mt-12 grid grid-cols-1 gap-x-8 gap-y-10 md:grid-cols-2">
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

          <!-- 3. Charger ses données : sans abonnement -->
          <div v-if="step === 'sync'" class="mt-3 max-w-lg rounded-lg border border-line bg-wash p-4" data-testid="procedure-free-sync">
            <p class="text-ink">{{ t('home.procedure.sync.free') }}</p>
            <RouterLink to="/googlesheet" class="mt-2 inline-block font-medium text-accent underline underline-offset-4 hover:text-accent-hover">
              {{ t('home.procedure.sync.link', { menu: `${MENU_NAMES.sheet} ${MENU_NAMES.connection}` }) }}
            </RouterLink>
          </div>

          <!-- 4. Demo : chaque type de graphique avec des profils types, sans abonnement -->
          <div v-if="step === 'explore'" class="mt-3 max-w-lg rounded-lg border border-line bg-wash p-4" data-testid="procedure-demo">
            <p class="text-ink">{{ t('home.procedure.explore.demo', { menu: MENU_NAMES.demo }) }}</p>
            <RouterLink :to="DEMO_PATH" class="mt-2 inline-block font-medium text-accent underline underline-offset-4 hover:text-accent-hover">
              {{ t('home.procedure.explore.demoLink', { menu: MENU_NAMES.demo }) }}
            </RouterLink>
          </div>
        </li>
      </ol>
    </div>
  </section>
</template>

<script setup>
import { useI18n } from 'vue-i18n'
import { MENU_NAMES } from '../../i18n/menu.js'
import { DEMO_PATH } from '../../lib/demo.js'

const { t } = useI18n()

// Textes : rubrique home.procedure de i18n/*.json
const STEPS = ['login', 'connect', 'sync', 'explore']
</script>
