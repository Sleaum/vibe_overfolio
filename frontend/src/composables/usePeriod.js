// Période d'une page mois par mois (Flow, Performance), gardée dans l'adresse : année (?annee=2026), puis mois de
// début et de fin (?de=2026-03&a=2026-09) dans cette année ou sur toute la période. Une année ou un mois absents des
// données sont ignorés. Changer d'année remet les mois à toute l'année. Affichage : components/PeriodPicker.vue.
//
// options : { years: () => ['2026', '2025'…] (du plus récent au plus ancien), monthsOf: (year) => ['2026-01'…] }
// Renvoie { year, months, range: { from, to, limited }, setYear, setMonths }.
import { computed } from 'vue'
import { useRoute, useRouter } from 'vue-router'

export function usePeriod({ years, monthsOf }) {
  const route = useRoute()
  const router = useRouter()

  const year = computed(() => {
    const asked = String(route.query.annee ?? '')
    return years().includes(asked) ? asked : ''
  })
  const months = computed(() => monthsOf(year.value))
  const range = computed(() => periodRange(months.value, route.query.de, route.query.a))

  const setYear = (value) => router.replace({ query: { ...route.query, annee: value || undefined, de: undefined, a: undefined } })
  function setMonths(chosen) {
    const list = months.value
    const full = !chosen || (chosen.from === list[0] && chosen.to === list[list.length - 1])
    router.replace({ query: { ...route.query, de: full ? undefined : chosen.from, a: full ? undefined : chosen.to } })
  }
  return { year, months, range, setYear, setMonths }
}

/**
 * Mois de début et de fin choisis dans `list` (mois 'AAAA-MM' dans l'ordre) : `from` et `to` de l'adresse s'ils sont
 * dans la liste, sinon le premier et le dernier ; remis dans l'ordre. `limited` : vrai si ce n'est pas toute la liste.
 */
export function periodRange(list, from, to) {
  const pick = (value) => (list.includes(String(value ?? '')) ? String(value) : '')
  const [first, last] = [list[0] ?? '', list[list.length - 1] ?? '']
  let [start, end] = [pick(from) || first, pick(to) || last]
  if (start > end) [start, end] = [end, start]
  return { from: start, to: end, limited: Boolean(list.length) && (start !== first || end !== last) }
}
