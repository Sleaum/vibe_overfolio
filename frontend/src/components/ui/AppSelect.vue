<!--
  Liste déroulante du site : même cadre, même flèche et même focus partout (formulaires, filtres, réglages des pages).
  - v-model : la valeur choisie (le type des <option :value> est gardé : nombre, texte…).
  - size : « lg » (44 px, champs principaux : onglet, enveloppe), « md » (40 px, par défaut), « sm » (36 px, petits
    réglages).
  - Les <option> (et <optgroup>) vont dans le contenu. Les attributs (id, aria-*, data-testid, disabled…) vont sur le
    <select> ; class et style sur le cadre, pour la largeur et les marges (« w-full sm:w-72 », « mt-1 »).
  Les listes à part restent à part : CurrencySelect et LanguageSelect (en-tête), CurrencyPicker (pastille d'ajout).
-->
<template>
  <div class="relative" :class="[display, $attrs.class]" :style="$attrs.style">
    <select
      v-bind="selectAttrs"
      v-model="model"
      class="w-full cursor-pointer appearance-none rounded-lg border border-line-strong bg-paper pl-3 pr-9 text-ink focus:outline-none focus-visible:ring-2 focus-visible:ring-accent disabled:cursor-not-allowed disabled:opacity-60"
      :class="SIZES[size]"
    >
      <slot />
    </select>
    <svg
      viewBox="0 0 20 20"
      class="pointer-events-none absolute right-2.5 top-1/2 h-5 w-5 -translate-y-1/2 text-ink-2"
      fill="none"
      stroke="currentColor"
      stroke-width="2"
      stroke-linecap="round"
      stroke-linejoin="round"
      aria-hidden="true"
    >
      <path d="M5 8l5 5 5-5" />
    </svg>
  </div>
</template>

<script setup>
import { computed, useAttrs } from 'vue'

defineOptions({ inheritAttrs: false })

defineProps({
  size: { type: String, default: 'md', validator: (value) => ['sm', 'md', 'lg'].includes(value) },
  // Largeur : « block » prend toute la ligne (champs de formulaire), « inline » la largeur du texte le plus long
  display: { type: String, default: 'inline-block' },
})
const model = defineModel({ type: [String, Number, Boolean, null], default: undefined })

const SIZES = {
  sm: 'h-9 text-sm',
  md: 'h-10 text-base',
  lg: 'h-11 text-[0.9375rem]',
}

const attrs = useAttrs()
const selectAttrs = computed(() => {
  const { class: _class, style: _style, ...rest } = attrs
  return rest
})
</script>
