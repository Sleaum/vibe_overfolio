<!--
  Curseur à deux poignées pour choisir un mois de début et un mois de fin parmi `months` ("2026-03"…, dans l'ordre).
  Deux curseurs natifs superposés : clavier (flèches, Début, Fin) et lecteurs d'écran sans code en plus. Seules les
  poignées captent la souris, sinon le curseur du dessus masquerait celui du dessous. Les poignées ne se croisent pas.
  Événement `change` ({ from, to }) à chaque déplacement.
-->
<template>
  <div data-testid="month-range">
    <div class="relative h-6">
      <div class="absolute inset-x-0 top-1/2 h-1 -translate-y-1/2 rounded-full bg-line-strong" aria-hidden="true" />
      <div
        class="absolute top-1/2 h-1 -translate-y-1/2 rounded-full bg-accent"
        :style="{ left: `${position(fromIndex)}%`, width: `${position(toIndex) - position(fromIndex)}%` }"
        aria-hidden="true"
      />
      <input
        v-for="handle in HANDLES"
        :key="handle.key"
        type="range"
        min="0"
        :max="last"
        step="1"
        :value="handle.key === 'from' ? fromIndex : toIndex"
        :aria-label="t(handle.label)"
        :aria-valuetext="formatMonthKey(months[handle.key === 'from' ? fromIndex : toIndex])"
        :data-testid="`month-${handle.key}`"
        :class="THUMB"
        @input="move(handle.key, Number($event.target.value), $event.target)"
      />
    </div>
    <div class="relative mt-1 h-4 text-xs text-ink-3" aria-hidden="true">
      <span
        v-for="tick in ticks"
        :key="tick.key"
        class="absolute top-0 whitespace-nowrap"
        :class="[tick.align, { 'hidden sm:inline': tick.minor }]"
        :style="{ left: `${position(tick.index)}%` }"
      >
        {{ formatMonthKeyTiny(tick.key) }}
      </span>
    </div>
  </div>
</template>

<script setup>
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'
import { formatMonthKey, formatMonthKeyTiny } from '../../lib/format.js'

const { t } = useI18n()

const props = defineProps({
  months: { type: Array, required: true },
  from: { type: String, default: '' }, // vide : premier mois
  to: { type: String, default: '' }, // vide : dernier mois
})
const emit = defineEmits(['change'])

const HANDLES = [
  { key: 'from', label: 'monthRange.from' },
  { key: 'to', label: 'monthRange.to' },
]
const THUMB = [
  'pointer-events-none absolute inset-0 h-6 w-full appearance-none bg-transparent focus:outline-none',
  '[&::-webkit-slider-thumb]:pointer-events-auto [&::-webkit-slider-thumb]:h-5 [&::-webkit-slider-thumb]:w-5',
  '[&::-webkit-slider-thumb]:cursor-pointer [&::-webkit-slider-thumb]:appearance-none [&::-webkit-slider-thumb]:rounded-full',
  '[&::-webkit-slider-thumb]:border-2 [&::-webkit-slider-thumb]:border-paper [&::-webkit-slider-thumb]:bg-accent',
  'focus-visible:[&::-webkit-slider-thumb]:ring-2 focus-visible:[&::-webkit-slider-thumb]:ring-accent',
  '[&::-moz-range-thumb]:pointer-events-auto [&::-moz-range-thumb]:h-4 [&::-moz-range-thumb]:w-4',
  '[&::-moz-range-thumb]:cursor-pointer [&::-moz-range-thumb]:rounded-full [&::-moz-range-thumb]:border-2',
  '[&::-moz-range-thumb]:border-paper [&::-moz-range-thumb]:bg-accent',
  'focus-visible:[&::-moz-range-thumb]:ring-2 focus-visible:[&::-moz-range-thumb]:ring-accent',
].join(' ')

const last = computed(() => Math.max(props.months.length - 1, 0))
const indexOf = (key, fallback) => {
  const index = props.months.indexOf(key)
  return index === -1 ? fallback : index
}
const fromIndex = computed(() => indexOf(props.from, 0))
const toIndex = computed(() => indexOf(props.to, last.value))
const position = (index) => (last.value ? (index / last.value) * 100 : 0)

// Graduations sous les mois qu'elles nomment, assez espacées pour rester lisibles : environ 7 (tous les deux mois sur
// une année), et sur un petit écran seulement les grandes (environ 4) ; la dernière toujours
const ticks = computed(() => {
  const n = props.months.length
  const [small, big] = [Math.max(1, Math.ceil(n / 7)), Math.max(1, Math.ceil(n / 4))]
  return props.months
    .map((key, index) => ({ key, index }))
    .filter(({ index }) => index === last.value || (index % small === 0 && last.value - index >= small))
    .map(({ key, index }) => {
      const major = index === last.value || (index % big === 0 && last.value - index >= big)
      const align = index === 0 ? '' : index === last.value ? '-translate-x-full' : '-translate-x-1/2'
      return { key, index, align, minor: !major }
    })
})

function move(handle, index, input) {
  // Une poignée s'arrête sur l'autre : le curseur natif est remis à la valeur gardée
  const from = handle === 'from' ? Math.min(index, toIndex.value) : fromIndex.value
  const to = handle === 'to' ? Math.max(index, fromIndex.value) : toIndex.value
  input.value = String(handle === 'from' ? from : to)
  emit('change', { from: props.months[from], to: props.months[to] })
}
</script>
