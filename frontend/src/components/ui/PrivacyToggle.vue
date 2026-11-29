<!--
  Bouton Privacy de l'en-tête (entre la devise et PDF) : masque tous les montants du site, ou les affiche de nouveau.
  Œil ouvert : montants visibles ; œil barré, sur fond teinté : montants masqués. aria-pressed annonce l'état.
  Le mot Privacy n'est écrit qu'entre 640 et 1024 px et à partir de 1536 px : ailleurs, l'icône seule (place du menu).
  État et mémorisation : lib/privacy.js ; masquage des montants : lib/format.js.
-->
<template>
  <button
    type="button"
    class="inline-flex h-11 shrink-0 items-center gap-1.5 rounded-lg px-2.5 text-sm font-semibold transition-colors"
    :class="privacyMode ? 'bg-accent-wash text-accent hover:text-accent-hover' : 'text-ink-2 hover:bg-wash hover:text-ink'"
    :aria-pressed="privacyMode"
    :aria-label="privacyMode ? t('privacy.show') : t('privacy.hide')"
    :title="privacyMode ? t('privacy.show') : t('privacy.hide')"
    data-testid="privacy-toggle"
    @click="togglePrivacy"
  >
    <svg v-if="privacyMode" viewBox="0 0 24 24" class="h-5 w-5" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
      <path d="M9.88 9.88a3 3 0 1 0 4.24 4.24" />
      <path d="M10.73 5.08A10.4 10.4 0 0 1 12 5c7 0 10 7 10 7a13.2 13.2 0 0 1-1.67 2.68" />
      <path d="M6.61 6.61A13.5 13.5 0 0 0 2 12s3 7 10 7a9.7 9.7 0 0 0 5.39-1.61" />
      <path d="M2 2l20 20" />
    </svg>
    <svg v-else viewBox="0 0 24 24" class="h-5 w-5" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
      <path d="M2 12s3-7 10-7 10 7 10 7-3 7-10 7-10-7-10-7z" />
      <circle cx="12" cy="12" r="3" />
    </svg>
    <span class="hidden sm:inline lg:hidden 2xl:inline">{{ MENU_NAMES.privacy }}</span>
  </button>
</template>

<script setup>
import { useI18n } from 'vue-i18n'
import { MENU_NAMES } from '../../i18n/menu.js'
import { privacyMode, togglePrivacy } from '../../lib/privacy.js'

const { t } = useI18n()
</script>
