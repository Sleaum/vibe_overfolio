<!--
  Choix des ETF de comparaison de la page Performance (au-dessus du graphique « Ta performance face aux ETF ») : une
  pastille par ETF comparé (bouton qui le retire), puis le menu « Ajouter un ETF » avec les autres. Même allure que
  CurrencyPicker.vue (Patrimoine par devise). Au moins un ETF reste. Le choix est gardé par le navigateur
  (lib/benchmarks.js, préférence `benchmarks`).
-->
<template>
  <div class="flex flex-wrap items-center gap-2" role="group" :aria-label="t('benchmarkPicker.label')" data-testid="benchmark-picker">
    <span class="text-sm text-ink-2">{{ t('benchmarkPicker.label') }}</span>
    <button
      v-for="id in selectedBenchmarks"
      :key="id"
      type="button"
      class="inline-flex h-8 items-center gap-2 rounded-full border border-accent bg-accent-wash px-3 text-sm font-medium text-accent disabled:cursor-not-allowed"
      :aria-label="t('benchmarkPicker.remove', { name: BENCHMARK_NAMES[id] })"
      :disabled="selectedBenchmarks.length === 1"
      :title="selectedBenchmarks.length === 1 ? t('performancePage.compareNone') : undefined"
      :data-testid="`benchmark-${id}`"
      @click="remove(id)"
    >
      {{ BENCHMARK_NAMES[id] }}
      <svg v-if="selectedBenchmarks.length > 1" viewBox="0 0 20 20" class="h-3.5 w-3.5" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" aria-hidden="true">
        <path d="M6 6l8 8M14 6l-8 8" />
      </svg>
    </button>
    <label v-if="others.length" class="relative inline-flex">
      <span class="sr-only">{{ t('benchmarkPicker.add') }}</span>
      <select
        class="h-8 appearance-none rounded-full border border-dashed border-line-strong bg-paper pl-3 pr-8 text-sm text-ink-2 hover:text-ink"
        :value="''"
        data-testid="benchmark-add"
        @change="add($event.target.value)"
      >
        <option value="">{{ t('benchmarkPicker.add') }}</option>
        <option v-for="id in others" :key="id" :value="id">{{ BENCHMARK_NAMES[id] }}</option>
      </select>
      <svg viewBox="0 0 20 20" class="pointer-events-none absolute right-2.5 top-1/2 h-4 w-4 -translate-y-1/2 text-ink-2" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
        <path d="M5 8l5 5 5-5" />
      </svg>
    </label>
    <span v-if="loading" class="text-sm text-ink-3" aria-live="polite">{{ t('benchmarkPicker.loading') }}</span>
  </div>
</template>

<script setup>
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'
import { BENCHMARK_IDS, BENCHMARK_NAMES, selectedBenchmarks, setBenchmarks } from '../../lib/benchmarks.js'

defineProps({
  loading: { type: Boolean, default: false },
})

const { t } = useI18n()
const others = computed(() => BENCHMARK_IDS.filter((id) => !selectedBenchmarks.value.includes(id)))

function add(id) {
  if (id) setBenchmarks([...selectedBenchmarks.value, id])
}

function remove(id) {
  if (selectedBenchmarks.value.length > 1) setBenchmarks(selectedBenchmarks.value.filter((item) => item !== id))
}
</script>
