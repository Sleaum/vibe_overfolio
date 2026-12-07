<!--
  Page « Monthly copy » de la rubrique GoogleSheet (/googlesheet/monthly-copy) : le relevé du mois en un clic. Recopie
  les lignes de l'onglet portfolio (sans la colonne A, valeurs seulement) sous la dernière ligne remplie de l'onglet
  history, dans la feuille Google elle-même : le geste fait à la main chaque mois (copier, puis Coller les valeurs).
  Serveur : backend/googlesheet/history_copy.py, GET (aperçu) et POST /api/data/history-copy/ (copie, puis history
  actualisée sur le site si elle est dans la liste des onglets).
  - Aperçu à l'ouverture : lignes, plage copiée, première ligne de destination, date des positions ; en-têtes qui ne se
    correspondent pas (colonne B de portfolio -> colonne A de history, et ainsi de suite) ; relevé déjà présent à la
    même date (case « Copier quand même » obligatoire).
  - Seulement avec une feuille lue avec le compte Google (Connection) : sinon la page le dit.
  Ouverte aux membres (lib/access.js) : routes « member » de backend/core/member_routes.json.
-->
<template>
  <div class="max-w-3xl">
    <header>
      <h1 class="text-h2 text-ink">{{ t('pages.sheetMonthlyCopy') }}</h1>
      <p class="mt-3 text-lead text-ink-2">{{ t('monthlyCopy.lead') }}</p>
    </header>

    <ol class="mt-6 list-decimal space-y-1 pl-5 text-ink-2">
      <li v-for="(line, index) in tList('monthlyCopy.how')" :key="index">{{ line }}</li>
    </ol>

    <section class="mt-8 rounded-xl border border-line bg-paper p-5 shadow-soft sm:p-6" aria-labelledby="titre-apercu" aria-live="polite">
      <div class="flex flex-wrap items-center justify-between gap-3">
        <h2 id="titre-apercu" class="text-h3 text-ink">{{ t('monthlyCopy.previewTitle') }}</h2>
        <AppButton variant="secondary" :disabled="loading || copying" data-testid="monthly-copy-refresh" @click="load">
          {{ loading ? t('monthlyCopy.reading') : t('monthlyCopy.reread') }}
        </AppButton>
      </div>

      <p v-if="loading && !preview" class="mt-4 text-ink-2">{{ t('monthlyCopy.reading') }}</p>

      <div v-else-if="error" class="mt-4 rounded-lg border border-line-strong bg-wash p-4 text-ink" role="alert" data-testid="monthly-copy-error">
        <p>{{ error }}</p>
        <RouterLink v-if="needsGoogle" to="/googlesheet" class="mt-2 inline-block font-medium text-accent underline underline-offset-4">
          {{ t('monthlyCopy.toConnection', { menu: MENU_NAMES.connection }) }}
        </RouterLink>
      </div>

      <template v-if="preview">
        <dl class="mt-4 grid grid-cols-1 gap-x-6 gap-y-3 sm:grid-cols-2" data-testid="monthly-copy-preview">
          <div>
            <dt class="text-sm text-ink-3">{{ t('monthlyCopy.rows') }}</dt>
            <dd class="text-ink">{{ t('monthlyCopy.rowsValue', { rows: preview.rows, columns: preview.columns }) }}</dd>
          </div>
          <div>
            <dt class="text-sm text-ink-3">{{ t('monthlyCopy.from') }}</dt>
            <dd class="font-mono text-sm text-ink">{{ preview.source_range }}</dd>
          </div>
          <div>
            <dt class="text-sm text-ink-3">{{ t('monthlyCopy.to') }}</dt>
            <dd class="text-ink">{{ t('monthlyCopy.toValue', { row: preview.target_row }) }}</dd>
          </div>
          <div v-if="preview.dates.length">
            <dt class="text-sm text-ink-3">{{ t('monthlyCopy.date') }}</dt>
            <dd class="text-ink">{{ preview.dates.map((iso) => formatDateLong(iso)).join(', ') }}</dd>
          </div>
        </dl>

        <div v-if="preview.mismatches.length" class="mt-5 rounded-lg border border-line bg-wash p-4" role="note" data-testid="monthly-copy-mismatches">
          <p class="font-medium text-ink">{{ t('monthlyCopy.mismatchTitle') }}</p>
          <ul class="mt-2 space-y-1 text-sm text-ink-2">
            <li v-for="item in preview.mismatches" :key="item.source">
              {{ t('monthlyCopy.mismatchLine', { source: item.source || '—', target: item.target || '—' }) }}
            </li>
          </ul>
        </div>

        <div v-if="preview.duplicates" class="mt-5 rounded-lg border border-line bg-wash p-4" role="note" data-testid="monthly-copy-duplicates">
          <p class="text-ink">{{ t('monthlyCopy.duplicates', { count: preview.duplicates }) }}</p>
          <label class="mt-3 flex cursor-pointer items-center gap-2.5 text-sm text-ink">
            <input v-model="confirmDuplicate" type="checkbox" class="h-4 w-4 rounded border-line-strong accent-accent" data-testid="monthly-copy-confirm" />
            {{ t('monthlyCopy.confirmDuplicate') }}
          </label>
        </div>

        <div class="mt-6 flex flex-wrap items-center gap-4">
          <AppButton :disabled="!canCopy" data-testid="monthly-copy-run" @click="copy">
            {{ copying ? t('monthlyCopy.copying') : t('monthlyCopy.copy', { rows: preview.rows }) }}
          </AppButton>
          <p class="text-sm text-ink-3">{{ t('monthlyCopy.warning') }}</p>
        </div>
      </template>

      <p v-if="done" class="mt-5 rounded-lg border border-line bg-wash p-4 text-ink" role="status" data-testid="monthly-copy-done">
        {{ done }}
        <RouterLink v-if="!doneSynced" to="/googlesheet" class="font-medium text-accent underline underline-offset-4">
          {{ t('monthlyCopy.refreshAll', { menu: MENU_NAMES.connection }) }}
        </RouterLink>
      </p>
    </section>
  </div>
</template>

<script setup>
import { computed, onMounted, ref } from 'vue'
import { useI18n } from 'vue-i18n'
import AppButton from '../components/ui/AppButton.vue'
import { MENU_NAMES } from '../i18n/menu.js'
import { previewHistoryCopy, runHistoryCopy } from '../lib/api.js'
import { formatDateLong } from '../lib/format.js'
import { tList } from '../i18n/index.js'

const { t } = useI18n()

const preview = ref(null)
const loading = ref(false)
const copying = ref(false)
const error = ref('')
const errorCode = ref('')
const confirmDuplicate = ref(false)
const done = ref('')
const doneSynced = ref(true)

const needsGoogle = computed(() => errorCode.value === 'history_copy_google_only')
const canCopy = computed(
  () => Boolean(preview.value) && !loading.value && !copying.value && (!preview.value.duplicates || confirmDuplicate.value),
)

async function load() {
  loading.value = true
  error.value = ''
  errorCode.value = ''
  try {
    preview.value = await previewHistoryCopy()
    confirmDuplicate.value = false
  } catch (err) {
    preview.value = null
    error.value = err.message
    errorCode.value = err.code ?? ''
  } finally {
    loading.value = false
  }
}

async function copy() {
  if (!canCopy.value) return
  copying.value = true
  error.value = ''
  done.value = ''
  try {
    const result = await runHistoryCopy({ rows: preview.value.rows, confirmDuplicate: confirmDuplicate.value })
    doneSynced.value = result.synced
    done.value = t(result.synced ? 'monthlyCopy.doneSynced' : 'monthlyCopy.done', { rows: result.rows, row: result.target_row })
    await load() // nouvel aperçu : la prochaine copie irait sous les lignes collées, et le relevé est maintenant là
  } catch (err) {
    error.value = err.message
    errorCode.value = err.code ?? ''
  } finally {
    copying.value = false
  }
}

onMounted(load)
</script>
