<!--
  Liste de cartes de graphiques pour une page qui en réunit plusieurs (Portfolio Flow, Enveloppes, Volatilité).
  Chaque table n'est chargée qu'une fois pour toute la page. `transform` (facultatif) modifie une table avant qu'elle
  n'arrive aux graphiques, par exemple pour ne garder qu'une année.
  Expose `tables` (les tables chargées) et `tableOf(nom)` pour la page qui l'utilise. Slot `between` (facultatif) :
  posé après les `splitAfter` premières cartes, une même requête par table servant les deux parties.
-->
<template>
  <div class="space-y-8">
    <template v-for="(card, index) in cards" :key="card.spec.slug">
      <ChartCard :spec="card.spec" :data="card.data" :error="card.error" :reload="card.reload" />
      <!-- Contenu de la page posé après les `splitAfter` premières cartes (Volatility : choix des périodes) -->
      <div v-if="$slots.between && index === splitAfter - 1"><slot name="between" /></div>
    </template>
  </div>
</template>

<script setup>
import { computed } from 'vue'
import { useTable } from '../../composables/useTable.js'
import ChartCard from './ChartCard.vue'

const props = defineProps({
  charts: { type: Array, required: true },
  transform: { type: Function, default: null }, // (table, spec) -> table
  splitAfter: { type: Number, default: 0 }, // slot « between » après ce nombre de cartes (0 : pas de slot)
})

// Une seule requête par table, même si plusieurs graphiques la lisent (history avec le mois prochain à part)
const tableKey = (spec) => [spec.table, spec.projection && 'projection'].filter(Boolean).join('+')
const tables = Object.fromEntries(
  [...new Map(props.charts.map((spec) => [tableKey(spec), spec])).entries()].map(([key, spec]) => [
    key,
    useTable(spec.table, { projection: Boolean(spec.projection) }),
  ]),
)

/** Table `name` chargée pour ces graphiques (la première, s'il y en a plusieurs versions). */
const tableOf = (name) => Object.entries(tables).find(([key]) => key.split('+')[0] === name)?.[1] ?? null

const cards = computed(() =>
  props.charts
    .filter((spec) => !spec.hidden?.()) // graphique qui ne s'affiche que dans un mode (ex. « Tes dettes » en Brut)
    .map((spec) => {
      const table = tables[tableKey(spec)]
      const data = table.data.value
      return {
        spec,
        data: data && props.transform ? props.transform(data, spec) : data,
        error: table.error.value,
        reload: table.reload,
      }
    }),
)

defineExpose({ tables, tableOf })
</script>
