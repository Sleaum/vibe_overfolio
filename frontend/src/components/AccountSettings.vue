<!--
  Réglages du menu du compte (AccountMenu.vue : menu du bouton en haut à droite, et sa version du menu burger) :
  devise d'affichage, langue, mode sombre, Privacy (montants masqués), puis PDF de tout le site.
  Une ligne par réglage, libellé à gauche, valeur ou interrupteur à droite, utilisable au clavier ; les deux bascules
  sont des interrupteurs (role="switch").
  Où chaque choix est gardé : devise (lib/displayCurrency.js), mode (composables/useTheme.js) et Privacy (lib/privacy.js)
  sur le profil d'un compte connecté, sinon par le navigateur ; langue (i18n/index.js) par le navigateur.
  Événement `pdf` : le menu se ferme, puis l'export commence (lib/pdfExport.js).
-->
<template>
  <ul class="space-y-0.5" :aria-label="t('account.settings')">
    <li>
      <CurrencySelect variant="row" />
    </li>
    <li>
      <LanguageSelect variant="row" />
    </li>
    <li>
      <button type="button" role="switch" :aria-checked="isDark" :class="ROW" data-testid="theme-switch" @click="toggleTheme">
        <span>{{ t('theme.dark') }}</span>
        <span :class="[TRACK, isDark ? 'bg-accent' : 'bg-line-strong']" aria-hidden="true">
          <span :class="[KNOB, isDark ? 'translate-x-4' : '']" />
        </span>
      </button>
    </li>
    <li>
      <button
        type="button"
        role="switch"
        :aria-checked="privacyMode"
        :class="ROW"
        :title="t('privacy.help')"
        data-testid="privacy-toggle"
        @click="togglePrivacy"
      >
        <span>{{ t('privacy.label') }}</span>
        <span :class="[TRACK, privacyMode ? 'bg-accent' : 'bg-line-strong']" aria-hidden="true">
          <span :class="[KNOB, privacyMode ? 'translate-x-4' : '']" />
        </span>
      </button>
    </li>
    <!-- Tout le site en PDF : seulement avec un accès complet (les autres pages mèneraient à l'abonnement) -->
    <li v-if="hasFullAccess(session)">
      <button
        type="button"
        :class="ROW"
        :disabled="pdfExport.running"
        :aria-busy="pdfExport.running"
        data-testid="pdf-button"
        @click="emit('pdf')"
      >
        <span>{{ t('nav.pdfTitle') }}</span>
      </button>
    </li>
  </ul>
</template>

<script setup>
import { useI18n } from 'vue-i18n'
import { useTheme } from '../composables/useTheme.js'
import { hasFullAccess } from '../lib/access.js'
import { session } from '../lib/auth.js'
import { pdfExport } from '../lib/pdfExport.js'
import { privacyMode, togglePrivacy } from '../lib/privacy.js'
import CurrencySelect from './ui/CurrencySelect.vue'
import LanguageSelect from './ui/LanguageSelect.vue'

const emit = defineEmits(['pdf'])
const { t } = useI18n()
const { isDark, toggle: toggleTheme } = useTheme()

// Une ligne de menu ; interrupteur (piste et curseur) à droite des bascules
const ROW =
  'flex h-11 w-full items-center justify-between gap-3 rounded-lg px-3 text-left text-sm font-medium text-ink-2 ' +
  'transition-colors hover:bg-wash hover:text-ink disabled:opacity-50'
const TRACK = 'relative inline-flex h-5 w-9 shrink-0 items-center rounded-full p-0.5 transition-colors'
const KNOB = 'h-4 w-4 rounded-full bg-paper shadow-soft transition-transform motion-reduce:transition-none'
</script>
