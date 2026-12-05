<!--
  Page « Diversifier » de la rubrique Models (/models/diversifier, menu à gauche : ModelsLayout.vue) : actions,
  obligations et un actif diversifiant choisi par onglet ; frontière efficiente, portefeuille tangent et levier, comparés
  aux actions et obligations seules. Données : séries de Damodaran sur la période choisie (lib/parametric.js).
  Carte : components/models/DiversifierFrontier.vue ; calculs : lib/diversifier.js ; graphique : lib/charts/diversifier.js.
-->
<template>
  <div>
    <header class="max-w-3xl">
      <p class="text-sm font-semibold text-ink-3">{{ MENU_NAMES.diversifier }}</p>
      <h1 class="mt-1 text-h2 text-ink">{{ t('pages.modelsDiversifier') }}</h1>
      <p class="mt-3 text-lead text-ink-2">{{ t('diversifierPage.pageLead') }}</p>
      <p class="mt-2 text-sm text-ink-3">{{ t('modelsPage.disclaimer') }}</p>
    </header>

    <DiversifierFrontier />

    <p class="mt-6 max-w-3xl text-sm text-ink-2">
      {{ t('parametricPage.sourceText', { name: SOURCE.name }) }}
      <a :href="SOURCE.url" target="_blank" rel="noopener" class="font-semibold text-accent underline-offset-4 hover:underline">{{ t('parametricPage.sourceLink') }}</a>
    </p>
  </div>
</template>

<script setup>
import { useI18n } from 'vue-i18n'
import DiversifierFrontier from '../components/models/DiversifierFrontier.vue'
import { MENU_NAMES } from '../i18n/menu.js'
import { SOURCE } from '../lib/backtestData.js'

const { t } = useI18n()
</script>
