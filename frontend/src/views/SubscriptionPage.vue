<!--
  Page d'abonnement (/abonnement). Pour un membre (connecté, sans accès complet), c'est là que mènent Charts, Simulation
  et Models (garde du routeur, lib/access.js ; réponse 402 de l'API, lib/api.js) : elle dit ce qui est réservé et
  renvoie vers la page GoogleSheet, ouverte aux membres. Le paiement en ligne (Stripe) viendra compléter cette page.
  Avec un accès complet : rien à faire, lien vers la page demandée (?next=) ou vers Charts.
-->
<template>
  <div class="page-container py-12 sm:py-16">
    <div class="mx-auto w-full max-w-xl">
      <div class="rounded-xl border border-line bg-paper p-6 shadow-soft sm:p-8">
        <h1 class="text-h2 text-ink">{{ t('pages.subscription') }}</h1>

        <!-- Accès complet -->
        <template v-if="hasFullAccess(session)">
          <p class="mt-4 text-ink-2" data-testid="subscription-full">{{ t('subscription.full') }}</p>
          <AppButton class="mt-8" :to="next">{{ t('subscription.continue') }}</AppButton>
        </template>

        <!-- Membre -->
        <template v-else>
          <p class="mt-4 text-ink-2" data-testid="subscription-member">{{ t('subscription.reserved') }}</p>
          <p class="mt-4 text-ink-2">{{ t('subscription.sheet') }}</p>
          <p class="mt-6 rounded-lg border border-line bg-wash p-4 text-sm text-ink-2">{{ t('subscription.soon') }}</p>
          <AppButton class="mt-8" variant="secondary" :to="{ name: 'SheetPage' }">{{ t('subscription.openSheet') }}</AppButton>
        </template>
      </div>
    </div>
  </div>
</template>

<script setup>
import { computed } from 'vue'
import { useRoute } from 'vue-router'
import { useI18n } from 'vue-i18n'
import AppButton from '../components/ui/AppButton.vue'
import { SUBSCRIPTION_PATH, hasFullAccess } from '../lib/access.js'
import { safeNext, session } from '../lib/auth.js'

const { t } = useI18n()
const route = useRoute()

// Page demandée avant d'arriver ici (Charts par défaut)
const next = computed(() => {
  const target = safeNext(typeof route.query.next === 'string' ? route.query.next : '/charts')
  return target === '/' || target.startsWith(SUBSCRIPTION_PATH) ? '/charts' : target
})
</script>
