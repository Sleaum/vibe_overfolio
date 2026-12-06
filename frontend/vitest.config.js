// Tests des calculs de src/lib/ (npm test). Config à part de vite.config.ts : les plugins de contrôle du build
// (couleurs, traductions) n'ont rien à faire ici, et les tests tournent sous Node, sans navigateur. Seul le plugin Vue
// est repris, pour les tests qui montent des composants (tests/memberPages.test.js, sous happy-dom).
// Les tests sont dans tests/ et pas dans src/ : le contrôle des traductions du build lit tout src/.

import vue from '@vitejs/plugin-vue'
import { defineConfig } from 'vitest/config'

export default defineConfig({
  plugins: [vue()],
  // Mêmes drapeaux que vite.config.ts : sans eux, vue-i18n avertit à chaque import
  define: {
    __VUE_I18N_FULL_INSTALL__: true,
    __VUE_I18N_LEGACY_API__: false,
    __INTLIFY_PROD_DEVTOOLS__: false,
  },
  test: {
    environment: 'node',
    include: ['tests/**/*.test.js'],
    setupFiles: ['tests/setup.js'],
  },
})
