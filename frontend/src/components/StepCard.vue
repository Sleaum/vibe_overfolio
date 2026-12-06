<!--
  Carte d'une étape de la page GoogleSheet › Connection (views/SourcePage.vue) : en-tête avec le rond numéroté, le titre
  et l'état de l'étape, les mêmes que dans le suivi des étapes sous le menu de gauche (ConnectionSteps.vue), puis le
  contenu de l'étape. L'id de la carte est l'ancre de l'étape (lib/connectionSteps.js) : le suivi y mène.
  Props : `step` (une étape de connectionSteps()), `number` (1 à 4).
-->
<template>
  <section :id="step.anchor" class="scroll-mt-24 rounded-xl border border-line bg-paper shadow-soft" :aria-labelledby="`${step.anchor}-titre`">
    <header class="flex items-center gap-3 border-b border-line px-5 py-4">
      <span
        aria-hidden="true"
        class="flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-sm font-bold"
        :class="{
          'bg-success text-on-accent': step.status === 'done',
          'border-2 border-accent bg-accent-wash text-accent': step.status === 'current',
          'border-2 border-line-strong bg-paper text-ink-3': step.status === 'todo',
        }"
      >
        <svg v-if="step.status === 'done'" viewBox="0 0 24 24" class="h-4 w-4" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round">
          <path d="M5 12l5 5L20 7" />
        </svg>
        <template v-else>{{ number }}</template>
      </span>
      <h2 :id="`${step.anchor}-titre`" class="text-h3 text-ink">{{ t(stepTitleKey(step)) }}</h2>
      <span
        class="ml-auto shrink-0 text-sm font-semibold"
        :class="{ 'text-success': step.status === 'done', 'text-accent': step.status === 'current', 'text-ink-3': step.status === 'todo' }"
      >
        {{ t(`connectionSteps.status.${step.status}`) }}
      </span>
    </header>
    <div class="p-5">
      <slot />
    </div>
  </section>
</template>

<script setup>
import { useI18n } from 'vue-i18n'
import { stepTitleKey } from '../lib/connectionSteps.js'

defineProps({
  step: { type: Object, required: true },
  number: { type: Number, required: true },
})

const { t } = useI18n()
</script>
