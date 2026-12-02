<!--
  Choix du portefeuille à tester d'une méthode de Simulation (Backtesting, Stress testing) : ta répartition
  d'aujourd'hui, ta cible de Models > Target, ou un portefeuille modèle de Classic. v-model : la source
  (« today », « target », « model:<clé> », composables/useTestedPortfolio.js) ; `hint` : la phrase d'aide.
-->
<template>
  <div>
    <label :for="id" class="block text-sm font-medium text-ink">{{ t('testedPortfolio.source.label') }}</label>
    <select
      :id="id"
      :value="modelValue"
      class="mt-1 w-full max-w-md rounded-lg border border-line-strong bg-paper px-3 py-2 text-ink focus:outline-none focus-visible:ring-2 focus-visible:ring-accent"
      :aria-describedby="`${id}-aide`"
      @change="emit('update:modelValue', $event.target.value)"
    >
      <optgroup :label="t('testedPortfolio.source.mine')">
        <option value="today">{{ t('testedPortfolio.source.today') }}</option>
        <option value="target">{{ t('testedPortfolio.source.target') }}</option>
      </optgroup>
      <optgroup :label="t('testedPortfolio.source.models')">
        <option v-for="model in MODEL_CHOICES" :key="model.key" :value="`model:${model.key}`">{{ model.name }}</option>
      </optgroup>
    </select>
    <p :id="`${id}-aide`" class="mt-1 text-sm text-ink-3">{{ hint }}</p>
  </div>
</template>

<script setup>
import { useI18n } from 'vue-i18n'
import { MODEL_CHOICES } from '../../lib/backtest.js'

defineProps({
  modelValue: { type: String, required: true },
  hint: { type: String, default: '' },
  id: { type: String, default: 'portefeuille-teste' },
})
const emit = defineEmits(['update:modelValue'])
const { t } = useI18n()
</script>
