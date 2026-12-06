<!--
  Page Admin (/owner) : propriétaire du site seulement (OWNER_EMAILS du serveur). Lecture seule : les droits se
  changent sur le serveur avec `manage.py access`.
  - En haut, la synthèse (GET /api/owner/summary/) : nombre de comptes, comptes actifs (5 min, 24 h), sessions
    ouvertes, comptes par accès, abonnements par statut Stripe ; liens vers Grafana et Prometheus si le serveur
    a GRAFANA_URL.
  - En dessous, les comptes (GET /api/owner/accounts/) : recherche dans l'adresse, tri, page par page.
  Garde du routeur : lib/access.js ; le serveur refuse de toute façon les autres comptes (403 owner_required).
-->
<template>
  <div class="page-container py-10 sm:py-14">
    <div class="flex flex-wrap items-start justify-between gap-4">
      <div>
        <h1 class="text-h2 text-ink">{{ t('pages.owner') }}</h1>
        <p class="mt-2 max-w-2xl text-ink-2">{{ t('owner.intro') }}</p>
      </div>
      <AppButton variant="secondary" size="sm" :disabled="busy" :aria-busy="busy" data-testid="owner-refresh" @click="loadAll">
        {{ busy ? t('owner.refreshing') : t('owner.refresh') }}
      </AppButton>
    </div>

    <p v-if="summaryError" role="alert" class="mt-6 rounded-lg border border-danger-line bg-danger-wash p-4 text-sm text-danger">
      {{ summaryError }}
    </p>

    <!-- Synthèse -->
    <div v-if="summary" class="mt-8" data-testid="owner-summary">
      <dl class="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <div v-for="card in cards" :key="card.key" class="rounded-xl border border-line bg-paper p-4 shadow-soft">
          <dt class="text-sm text-ink-2">{{ card.label }}</dt>
          <dd class="mt-1 text-2xl font-semibold text-ink">{{ formatNumber(card.value) }}</dd>
        </div>
      </dl>

      <div class="mt-4 grid gap-3 md:grid-cols-2">
        <section class="rounded-xl border border-line bg-paper p-4 shadow-soft">
          <h2 class="font-semibold text-ink">{{ t('owner.accessTitle') }}</h2>
          <ul class="mt-3 space-y-1.5 text-sm">
            <li v-for="kind in ACCESS_KINDS" :key="kind" class="flex justify-between gap-4">
              <span class="text-ink-2">{{ accessLabel(kind) }}</span>
              <span class="font-medium text-ink">{{ formatNumber(summary.by_access?.[kind] ?? 0) }}</span>
            </li>
          </ul>
        </section>
        <section class="rounded-xl border border-line bg-paper p-4 shadow-soft">
          <h2 class="font-semibold text-ink">{{ t('owner.subscriptionsTitle') }}</h2>
          <ul v-if="subscriptionRows.length" class="mt-3 space-y-1.5 text-sm">
            <li v-for="[status, count] in subscriptionRows" :key="status" class="flex justify-between gap-4">
              <span class="text-ink-2">{{ statusLabel(status) }}</span>
              <span class="font-medium text-ink">{{ formatNumber(count) }}</span>
            </li>
          </ul>
          <p v-else class="mt-3 text-sm text-ink-3">{{ t('owner.noSubscription') }}</p>
        </section>
      </div>

      <section v-if="summary.monitoring?.grafana" class="mt-4 rounded-xl border border-line bg-paper p-4 shadow-soft" data-testid="owner-monitoring">
        <h2 class="font-semibold text-ink">{{ t('owner.monitoringTitle') }}</h2>
        <p class="mt-1 text-sm text-ink-2">{{ t('owner.monitoringText') }}</p>
        <div class="mt-3 flex flex-wrap gap-3">
          <AppButton :href="summary.monitoring.grafana" variant="secondary" size="sm" target="_blank" rel="noopener noreferrer">
            {{ t('owner.openGrafana') }}
          </AppButton>
          <AppButton
            v-if="summary.monitoring.prometheus"
            :href="summary.monitoring.prometheus"
            variant="secondary"
            size="sm"
            target="_blank"
            rel="noopener noreferrer"
          >
            {{ t('owner.openPrometheus') }}
          </AppButton>
        </div>
      </section>

      <p class="mt-3 text-xs text-ink-3">{{ t('owner.updatedAt', { time: formatDateTime(summary.generated_at) }) }}</p>
    </div>
    <div v-else-if="!summaryError" role="status" class="mt-8 h-32 rounded-xl bg-wash motion-safe:animate-pulse" />

    <!-- Comptes -->
    <section class="mt-10" data-testid="owner-accounts">
      <h2 class="text-h3 text-ink">{{ t('owner.accountsTitle') }}</h2>
      <div class="mt-4 flex flex-wrap items-end gap-3">
        <label class="flex min-w-[16rem] flex-1 flex-col gap-1 text-sm text-ink-2">
          {{ t('owner.search') }}
          <input
            v-model="query"
            type="search"
            autocomplete="off"
            class="h-10 rounded-lg border border-line-strong bg-paper px-3 text-ink placeholder:text-ink-3"
            :placeholder="t('owner.searchPlaceholder')"
            data-testid="owner-search"
          />
        </label>
        <label class="flex flex-col gap-1 text-sm text-ink-2">
          {{ t('owner.sortLabel') }}
          <AppSelect v-model="sort" class="text-ink" data-testid="owner-sort">
            <option v-for="option in sortOptions" :key="option.value" :value="option.value">{{ option.label }}</option>
          </AppSelect>
        </label>
      </div>

      <p v-if="accountsError" role="alert" class="mt-4 rounded-lg border border-danger-line bg-danger-wash p-4 text-sm text-danger">
        {{ accountsError }}
      </p>

      <div v-else class="mt-4 overflow-x-auto rounded-xl border border-line bg-paper shadow-soft">
        <table class="w-full min-w-[48rem] text-left text-sm" :aria-busy="accountsLoading">
          <thead class="border-b border-line bg-wash text-ink-2">
            <tr>
              <th scope="col" class="px-4 py-2.5 font-medium">{{ t('owner.columns.email') }}</th>
              <th scope="col" class="px-4 py-2.5 font-medium">{{ t('owner.columns.access') }}</th>
              <th scope="col" class="px-4 py-2.5 font-medium">{{ t('owner.columns.subscription') }}</th>
              <th scope="col" class="px-4 py-2.5 font-medium">{{ t('owner.columns.created') }}</th>
              <th scope="col" class="px-4 py-2.5 font-medium">{{ t('owner.columns.lastSeen') }}</th>
            </tr>
          </thead>
          <tbody>
            <tr v-for="row in list?.results ?? []" :key="row.email" class="border-b border-line last:border-0">
              <td class="px-4 py-2.5">
                <p class="text-ink">{{ row.email }}</p>
                <p v-if="row.name" class="text-xs text-ink-3">{{ row.name }}</p>
              </td>
              <td class="px-4 py-2.5 text-ink-2">
                {{ accessLabel(row.access) }}
                <span v-if="row.access === 'free'" class="block text-xs text-ink-3">
                  {{ row.free_until ? t('owner.freeUntil', { date: formatDateShort(row.free_until) }) : t('owner.freeForever') }}
                </span>
              </td>
              <td class="px-4 py-2.5 text-ink-2">
                <template v-if="row.subscription">
                  {{ statusLabel(row.subscription.status) }}
                  <span v-if="row.subscription.current_period_end" class="block text-xs text-ink-3">
                    {{
                      t(row.subscription.cancel_at_period_end ? 'owner.stopsOn' : 'owner.periodEnd', {
                        date: formatDateShort(row.subscription.current_period_end),
                      })
                    }}
                  </span>
                </template>
                <span v-else class="text-ink-3">{{ t('owner.noneShort') }}</span>
              </td>
              <td class="px-4 py-2.5 text-ink-2">{{ formatDateShort(row.created_at) }}</td>
              <td class="px-4 py-2.5 text-ink-2">{{ row.last_seen ? formatDateTime(row.last_seen) : t('owner.never') }}</td>
            </tr>
            <tr v-if="list && !list.results.length">
              <td colspan="5" class="px-4 py-6 text-center text-ink-3">{{ t('owner.noResult') }}</td>
            </tr>
            <tr v-if="!list">
              <td colspan="5" class="px-4 py-6 text-center text-ink-3">{{ t('owner.loading') }}</td>
            </tr>
          </tbody>
        </table>
      </div>

      <div v-if="list" class="mt-3 flex flex-wrap items-center justify-between gap-3 text-sm text-ink-2">
        <span>{{ t('owner.found', { count: formatNumber(list.count) }) }}</span>
        <div class="flex items-center gap-3">
          <AppButton variant="secondary" size="sm" :disabled="list.page <= 1 || accountsLoading" @click="goTo(list.page - 1)">
            {{ t('owner.previous') }}
          </AppButton>
          <span>{{ t('owner.pageOf', { page: list.page, pages: list.pages }) }}</span>
          <AppButton variant="secondary" size="sm" :disabled="list.page >= list.pages || accountsLoading" @click="goTo(list.page + 1)">
            {{ t('owner.next') }}
          </AppButton>
        </div>
      </div>
    </section>
  </div>
</template>

<script setup>
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import AppSelect from '../components/ui/AppSelect.vue'
import { useI18n } from 'vue-i18n'
import AppButton from '../components/ui/AppButton.vue'
import { getOwnerAccounts, getOwnerSummary } from '../lib/api.js'
import { formatDateShort, formatDateTime, formatNumber } from '../lib/format.js'

const { t, te } = useI18n()

// Accès d'un compte, dans l'ordre de la synthèse (mêmes valeurs que backend/ownerpanel/views.py)
const ACCESS_KINDS = ['owner', 'free', 'subscriber', 'member', 'blocked', 'disabled']
const PAGE_SIZE = 25
const SEARCH_DELAY = 300 // ms : une requête quand on s'arrête de taper

const summary = ref(null)
const summaryError = ref('')
const list = ref(null)
const accountsError = ref('')
const accountsLoading = ref(false)
const summaryLoading = ref(false)
const query = ref('')
const sort = ref('email')
const page = ref(1)
let lastRequest = 0
let searchTimer = null

const busy = computed(() => summaryLoading.value || accountsLoading.value)

const cards = computed(() => [
  { key: 'accounts', label: t('owner.cards.accounts'), value: summary.value?.accounts ?? 0 },
  { key: 'now', label: t('owner.cards.activeNow'), value: summary.value?.active_5_min ?? 0 },
  { key: 'day', label: t('owner.cards.activeDay'), value: summary.value?.active_24_h ?? 0 },
  { key: 'sessions', label: t('owner.cards.sessions'), value: summary.value?.sessions ?? 0 },
])

const subscriptionRows = computed(() => Object.entries(summary.value?.subscriptions ?? {}))

const sortOptions = computed(() => [
  { value: 'email', label: t('owner.sort.email') },
  { value: '-email', label: t('owner.sort.emailDesc') },
  { value: '-last_seen', label: t('owner.sort.lastSeen') },
  { value: '-created', label: t('owner.sort.created') },
])

const accessLabel = (kind) => (te(`owner.access.${kind}`) ? t(`owner.access.${kind}`) : kind)
// Statut Stripe : traduit s'il est connu, sinon tel que Stripe le donne
const statusLabel = (status) => (te(`owner.status.${status}`) ? t(`owner.status.${status}`) : status)

async function loadSummary() {
  summaryLoading.value = true
  try {
    summary.value = await getOwnerSummary()
    summaryError.value = ''
  } catch (error) {
    summaryError.value = error.message
  } finally {
    summaryLoading.value = false
  }
}

async function loadAccounts() {
  const request = ++lastRequest // une réponse tardive ne doit pas écraser la plus récente
  accountsLoading.value = true
  try {
    const body = await getOwnerAccounts({ page: page.value, pageSize: PAGE_SIZE, q: query.value.trim(), sort: sort.value })
    if (request !== lastRequest) return
    list.value = body
    page.value = body.page
    accountsError.value = ''
  } catch (error) {
    if (request !== lastRequest) return
    accountsError.value = error.message
  } finally {
    if (request === lastRequest) accountsLoading.value = false
  }
}

function loadAll() {
  loadSummary()
  loadAccounts()
}

function goTo(target) {
  page.value = target
  loadAccounts()
}

watch(sort, () => goTo(1))
watch(query, () => {
  clearTimeout(searchTimer)
  searchTimer = setTimeout(() => goTo(1), SEARCH_DELAY)
})

onMounted(loadAll)
onBeforeUnmount(() => clearTimeout(searchTimer))
</script>
