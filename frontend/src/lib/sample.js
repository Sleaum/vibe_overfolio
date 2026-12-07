// Données FICTIVES, uniquement pour l'aperçu de la page de présentation (HeroPreview.vue).
// Rien ici ne vient de ta feuille : la page de vente ne doit jamais afficher tes vrais montants.

/** 25 relevés mensuels, de novembre 2024 à novembre 2026, au format de la table `history`. */
export function sampleHistory() {
  const wobble = [0, 1.2, -0.6, 1.9, 0.4, -1.4, 1.1, 0.8, -0.9, 1.6, 0.3, -0.5]
  const rows = []
  for (let i = 0; i < 25; i += 1) {
    const date = new Date(Date.UTC(2024, 10 + i, 1)).toISOString().slice(0, 10)
    rows.push({
      Date: date,
      'Assets Master Currency': Math.round(158_000 + i * 2_150 + wobble[i % wobble.length] * 1_600),
      'Liabilities Master Currency': Math.round(-41_500 + i * 480),
    })
  }
  return {
    name: 'history',
    columns: ['Date', 'Assets Master Currency', 'Liabilities Master Currency'],
    rows,
    synced_at: null,
  }
}
