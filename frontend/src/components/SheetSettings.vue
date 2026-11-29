<!--
  Paramètres d'accès au Google Sheet (page GoogleSheet).
  - Les champs sont préremplis avec les valeurs en vigueur : celles enregistrées ici, sinon celles du .env.
  - Deux modes : 1. lien public (feuille partagée par lien), 2. compte Google (compte connecté).
  - Les onglets à synchroniser ne sont pas ici : section Onglet de la page (SyncTabs.vue).
  - Mode compte Google (compte connecté) : autoriser l'accès (navigation vers Google), puis choisir la feuille
    dans le sélecteur de Google (lib/googlePicker.js) ; Overfolio n'a accès qu'à cette feuille.
  - Compte connecté : paramètres propres au compte (scope « account »), sans repli sur le .env du site.
  - Événements : `loaded` et `saved` avec la configuration ({ scope, source, mode, values, google, … }).
-->
<template>
  <section class="mt-10 rounded-xl border border-line bg-paper shadow-soft" aria-labelledby="sheet-settings-title">
    <div class="flex flex-col gap-3 p-5 sm:flex-row sm:items-center sm:justify-between">
      <div>
        <h2 id="sheet-settings-title" class="text-h3 text-ink">{{ t('sheetSettings.title') }}</h2>
        <p class="mt-1 text-sm text-ink-2" aria-live="polite">
          <template v-if="loading">{{ t('sheetSettings.loading') }}</template>
          <template v-else-if="loadError">{{ t('sheetSettings.unavailable') }}</template>
          <template v-else-if="isAccount && config?.source === 'page'">
            {{ updatedLabel ? t('sheetSettings.savedAccountOn', { date: updatedLabel }) : t('sheetSettings.savedAccount') }}
          </template>
          <template v-else-if="isAccount">{{ t('sheetSettings.accountEmpty') }}</template>
          <template v-else-if="config?.source === 'page'">
            {{ updatedLabel ? t('sheetSettings.savedHereOn', { date: updatedLabel }) : t('sheetSettings.savedHere') }}
          </template>
          <template v-else>{{ t('sheetSettings.fromEnv') }}</template>
          <span v-if="!loading && !loadError && config" class="block font-medium text-ink" data-testid="sheet-mode">
            {{ t(`sheetSettings.mode.${config.mode}`, { name: sheetName }) }}
          </span>
          <span v-if="isAccount" class="mt-1 block text-xs text-ink-3">{{ t('sheetSettings.scopeAccount', { email: google.email }) }}</span>
        </p>
      </div>
      <AppButton
        variant="secondary"
        size="sm"
        :aria-expanded="open"
        aria-controls="sheet-settings-form"
        @click="open = !open"
      >
        {{ open ? t('sheetSettings.hide') : t('sheetSettings.edit') }}
      </AppButton>
    </div>

    <div v-if="loadError" role="alert" class="mx-5 mb-5 rounded-lg border border-danger-line bg-danger-wash p-4">
      <p class="text-ink">{{ loadError }}</p>
      <AppButton variant="secondary" size="sm" class="mt-3" @click="load">{{ t('chartUi.retry') }}</AppButton>
    </div>

    <form
      v-show="open && config"
      id="sheet-settings-form"
      class="border-t border-line p-5"
      novalidate
      @submit.prevent="save"
    >
      <!-- Mode de connexion : 1 lien public, 2 compte Google -->
      <fieldset>
        <legend class="text-sm font-semibold uppercase tracking-wide text-ink-2">{{ t('sheetSettings.method.legend') }}</legend>
        <div class="mt-3 grid gap-3 md:grid-cols-2">
          <label
            v-for="option in METHODS"
            :key="option"
            class="flex cursor-pointer gap-3 rounded-lg border p-4 transition-colors"
            :class="method === option ? 'border-accent bg-accent-wash' : 'border-line-strong hover:bg-wash'"
          >
            <input v-model="method" type="radio" name="sheet-method" :value="option" class="mt-1 h-4 w-4 shrink-0 accent-accent" />
            <span>
              <span class="block font-semibold text-ink">{{ t(`sheetSettings.method.${option}.title`) }}</span>
              <span class="mt-1 block text-sm text-ink-2">{{ t(`sheetSettings.method.${option}.text`) }}</span>
            </span>
          </label>
        </div>
      </fieldset>

      <!-- Document (lien public) -->
      <fieldset v-if="method !== 'google'" class="mt-8">
        <legend class="text-sm font-semibold uppercase tracking-wide text-ink-2">{{ t('sheetSettings.document') }}</legend>
        <div class="mt-4 grid gap-5 md:grid-cols-2">
          <div v-for="field in DOC_FIELDS" :key="field.name" class="md:col-span-2">
            <label :for="`cfg-${field.name}`" class="block text-sm font-medium text-ink">{{ t(`sheetSettings.fields.${field.name}`) }}</label>
            <input
              :id="`cfg-${field.name}`"
              v-model="form[field.name]"
              type="text"
              autocomplete="off"
              spellcheck="false"
              :placeholder="field.placeholder"
              :aria-invalid="!!errors[field.name]"
              :aria-describedby="`cfg-${field.name}-help`"
              :class="inputClass(field.name)"
            />
            <p :id="`cfg-${field.name}-help`" class="mt-1.5 text-sm" :class="errors[field.name] ? 'text-danger' : 'text-ink-3'">
              {{ errors[field.name] || t(`sheetSettings.help.${field.name}`) }}
            </p>
          </div>
        </div>
      </fieldset>

      <!-- Compte Google (mode 2) : connexion, accord d'accès, puis choix de la feuille dans le sélecteur de Google -->
      <section v-if="method === 'google'" class="mt-8 rounded-lg border border-line p-5" aria-labelledby="sheet-google-title" data-testid="sheet-google">
        <h3 id="sheet-google-title" class="font-semibold text-ink">{{ t('sheetSettings.google.title') }}</h3>
        <p class="mt-2 max-w-2xl text-sm text-ink-2">{{ t('sheetSettings.google.text') }}</p>

        <!-- Serveur sans réglages Google (clé API, numéro de projet, clé de chiffrement) -->
        <p v-if="!google.available" class="mt-4 text-sm text-ink-3" data-testid="sheet-google-unavailable">
          {{ t('sheetSettings.google.unavailable') }}
        </p>
        <!-- Pas connecté -->
        <div v-else-if="!google.signed_in" class="mt-4">
          <AppButton variant="secondary" :to="{ path: '/newpage', query: { next: '/googlesheet?mode=google' } }" data-testid="sheet-google-sign-in">
            {{ t('sheetSettings.google.signInFirst') }}
          </AppButton>
        </div>
        <!-- Connecté, accès pas encore accordé -->
        <div v-else-if="!google.authorized" class="mt-4">
          <AppButton data-testid="sheet-google-authorize" @click="authorizeGoogle">{{ t('sheetSettings.google.authorize') }}</AppButton>
          <p class="mt-2 max-w-2xl text-xs text-ink-3">{{ t('sheetSettings.google.authorizeHelp', { email: google.email }) }}</p>
        </div>
        <!-- Accès accordé : choisir (ou changer) la feuille -->
        <div v-else class="mt-4 space-y-3">
          <p v-if="config?.mode === 'google'" class="text-sm text-ink" data-testid="sheet-google-chosen">
            {{ t('sheetSettings.google.chosen', { name: sheetName }) }}
          </p>
          <div class="flex flex-wrap items-center gap-3">
            <AppButton :disabled="picking || saving" :aria-busy="picking" data-testid="sheet-google-choose" @click="chooseSheet">
              {{ picking ? t('sheetSettings.google.picking') : config?.mode === 'google' ? t('sheetSettings.google.change') : t('sheetSettings.google.choose') }}
            </AppButton>
            <AppButton variant="ghost" :disabled="picking || saving" data-testid="sheet-google-revoke" @click="revokeGoogle">
              {{ t('sheetSettings.google.revoke') }}
            </AppButton>
          </div>
          <p class="text-xs text-ink-3">{{ t('sheetSettings.google.authorizedAs', { email: google.email }) }}</p>
        </div>
        <p v-if="googleNotice" class="mt-3 text-sm font-medium text-success" role="status">{{ googleNotice }}</p>
      </section>

      <div v-if="saveError" role="alert" class="mt-6 rounded-lg border border-danger-line bg-danger-wash p-4">
        <p class="font-semibold text-danger">{{ t('sheetSettings.saveFailed') }}</p>
        <p class="mt-1 text-ink">{{ saveError }}</p>
      </div>

      <div v-if="method !== 'google'" class="mt-6 flex flex-wrap items-center gap-3">
        <AppButton type="submit" :disabled="saving" :aria-busy="saving">
          {{ saving ? t('sheetSettings.saving') : t('sheetSettings.save') }}
        </AppButton>
        <AppButton variant="ghost" :disabled="saving || !dirty" @click="fill(config)">{{ t('sheetSettings.cancel') }}</AppButton>
        <AppButton
          v-if="config?.source === 'page'"
          variant="secondary"
          class="sm:ml-auto"
          :disabled="saving"
          @click="backToEnv"
        >
          {{ isAccount ? t('sheetSettings.clearAccount') : t('sheetSettings.backToEnv') }}
        </AppButton>
        <span v-if="notice" class="text-sm font-medium text-success" role="status">{{ notice }}</span>
      </div>
    </form>
  </section>
</template>

<script setup>
import { useI18n } from 'vue-i18n'
import { computed, onBeforeUnmount, onMounted, reactive, ref } from 'vue'
import AppButton from './ui/AppButton.vue'
import { useRoute, useRouter } from 'vue-router'
import {
  apiMessage,
  getPickerToken,
  getSheetConfig,
  googleDriveStartUrl,
  resetSheetConfig,
  revokeGoogleDrive,
  saveSheetConfig,
} from '../lib/api.js'
import { formatDateTime } from '../lib/format.js'
import { pickSpreadsheet } from '../lib/googlePicker.js'

const { t, locale } = useI18n()
const route = useRoute()
const router = useRouter()

const emit = defineEmits(['loaded', 'saved'])

// Noms et aides des champs : rubrique sheetSettings.fields / sheetSettings.help de i18n/*.json
const DOC_FIELDS = [
  {
    name: 'sheet_id',
    placeholder: 'https://docs.google.com/spreadsheets/d/…/edit',
  },
]
// Les onglets à synchroniser se règlent dans la section Onglet de la page (SyncTabs.vue) : ce formulaire ne les envoie pas,
// le serveur garde la liste enregistrée

// Modes de connexion (cartes à choix unique en haut du formulaire)
const METHODS = ['public_link', 'google']
const method = ref('public_link')

const FIELD_NAMES = DOC_FIELDS.map((field) => field.name)

const config = ref(null)
const loading = ref(true)
const loadError = ref('')
const open = ref(false)

const form = reactive(Object.fromEntries(FIELD_NAMES.map((name) => [name, ''])))
const errors = ref({})
const saving = ref(false)
const saveError = ref('')
const notice = ref('')

const updatedLabel = computed(() => (config.value?.updated_at ? formatDateTime(config.value.updated_at) : ''))

// Compte connecté : paramètres de son compte (jamais ceux du site)
const isAccount = computed(() => config.value?.scope === 'account')
const google = computed(() => config.value?.google ?? { available: false, signed_in: false, authorized: false, email: '' })
const sheetName = computed(() => config.value?.values?.doc_name || config.value?.values?.sheet_id || '')
const savedMethod = (next) => (next?.mode === 'google' || next?.method === 'google' ? 'google' : 'public_link')

const dirty = computed(
  () =>
    !!config.value &&
    (method.value !== savedMethod(config.value) ||
      FIELD_NAMES.some((name) => form[name] !== (config.value.values[name] ?? ''))),
)

function inputClass(name) {
  return [
    'mt-1.5 h-11 w-full rounded-lg border bg-paper px-3.5 text-[0.9375rem] text-ink placeholder:text-ink-3',
    errors.value[name] ? 'border-danger' : 'border-line-strong',
  ]
}

function fill(next) {
  if (!next) return
  method.value = savedMethod(next)
  for (const name of FIELD_NAMES) form[name] = next.values[name] ?? ''
  errors.value = {}
  saveError.value = ''
}

async function load() {
  loading.value = true
  loadError.value = ''
  try {
    config.value = await getSheetConfig()
    fill(config.value)
    // Formulaire ouvert d'office tant qu'aucun accès n'est configuré
    if (config.value.mode === 'none') open.value = true
    applyGoogleReturn()
    emit('loaded', config.value)
  } catch (err) {
    loadError.value = err.message
  } finally {
    loading.value = false
  }
}

onMounted(load)

let noticeTimer = 0
onBeforeUnmount(() => clearTimeout(noticeTimer))

function showNotice(text) {
  notice.value = text
  clearTimeout(noticeTimer)
  noticeTimer = setTimeout(() => {
    notice.value = ''
  }, 6000)
}

async function save() {
  if (saving.value) return
  saving.value = true
  errors.value = {}
  saveError.value = ''
  notice.value = ''
  try {
    config.value = await saveSheetConfig({ ...form })
    fill(config.value)
    showNotice(t('sheetSettings.savedNotice'))
    emit('saved', config.value)
  } catch (err) {
    errors.value = err.fields || {}
    saveError.value = Object.keys(errors.value).length ? t('sheetSettings.fixFields') : err.message
  } finally {
    saving.value = false
  }
}

async function backToEnv() {
  if (!window.confirm(isAccount.value ? t('sheetSettings.confirmClearAccount') : t('sheetSettings.confirmEnv'))) return
  saving.value = true
  saveError.value = ''
  try {
    config.value = await resetSheetConfig()
    fill(config.value)
    showNotice(isAccount.value ? t('sheetSettings.accountCleared') : t('sheetSettings.envRestored'))
    emit('saved', config.value)
  } catch (err) {
    saveError.value = err.message
  } finally {
    saving.value = false
  }
}

// ---------- Mode compte Google ----------
const picking = ref(false)
const googleNotice = ref('')

// Retour de Google (?google=connected ou ?google_error=<code>) ou lien vers le mode compte Google (?mode=google)
function applyGoogleReturn() {
  const { google: done, google_error: failure, mode, ...rest } = route.query
  if (!done && !failure && mode !== 'google') return
  method.value = 'google'
  open.value = true
  if (done === 'connected') googleNotice.value = t('sheetSettings.google.connected')
  if (typeof failure === 'string') saveError.value = apiMessage(failure, {}, t('login.error'))
  router.replace({ query: rest }) // un rechargement ne réaffiche pas le message
}

function authorizeGoogle() {
  window.location.assign(googleDriveStartUrl('/googlesheet?mode=google'))
}

async function chooseSheet() {
  picking.value = true
  saveError.value = ''
  googleNotice.value = ''
  try {
    const token = await getPickerToken()
    const doc = await pickSpreadsheet({
      accessToken: token.access_token,
      apiKey: token.api_key,
      appId: token.app_id,
      locale: locale.value,
    })
    if (!doc) return // sélecteur fermé sans choix
    saving.value = true
    config.value = await saveSheetConfig({ method: 'google', sheet_id: doc.id, doc_name: doc.name })
    fill(config.value)
    googleNotice.value = t('sheetSettings.google.saved', { name: doc.name || doc.id })
    emit('saved', config.value)
  } catch (err) {
    saveError.value =
      err.message === 'picker_unavailable' ? t('sheetSettings.google.pickerFailed') : Object.values(err.fields || {})[0] || err.message
    // Accès retiré entre-temps : la page repropose de l'autoriser
    if (['google_access_revoked', 'google_not_authorized'].includes(err.code)) await load()
  } finally {
    picking.value = false
    saving.value = false
  }
}

async function revokeGoogle() {
  if (!window.confirm(t('sheetSettings.google.confirmRevoke'))) return
  saving.value = true
  saveError.value = ''
  try {
    await revokeGoogleDrive()
    await load()
    method.value = 'google'
    googleNotice.value = t('sheetSettings.google.revoked')
  } catch (err) {
    saveError.value = err.message
  } finally {
    saving.value = false
  }
}

</script>
