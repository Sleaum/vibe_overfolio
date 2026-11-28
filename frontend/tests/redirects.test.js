import fs from 'node:fs'
import { describe, expect, it } from 'vitest'
import { CONFIG_FILES, withRedirects } from '../scripts/redirects.js'
import { getChart } from '../src/lib/charts/index.js'
import { sitePages } from '../src/lib/pdfExport.js'
import { SIMULATION_MENU } from '../src/lib/simulationMenu.js'
import { LEGACY_CHART_SLUGS, LEGACY_PAGES, legacyChartSlug } from '../src/router/legacyPaths.js'

describe('anciennes adresses', () => {
  it('chaque page mène à une page du site', () => {
    const pages = new Set([...sitePages(), ...SIMULATION_MENU.map((item) => item.to), '/charts'])
    for (const [from, to] of Object.entries(LEGACY_PAGES)) expect(pages, from).toContain(to)
  })

  it('chaque graphique mène à un graphique qui existe', () => {
    for (const from of Object.keys(LEGACY_CHART_SLUGS)) expect(getChart(legacyChartSlug(from)), from).not.toBeNull()
  })

  it('les graphiques de Volatility gardent leur période', () => {
    expect(legacyChartSlug('volatilite-6-mois')).toBe('volatility-6-months')
    expect(legacyChartSlug('volatilite-1-an')).toBe('volatility-1-year')
    expect(legacyChartSlug('volatilite-2-ans')).toBe('volatility-2-years')
    expect(getChart(legacyChartSlug('volatilite-3-mois'))?.slug).toBe('volatility-3-months')
    expect(getChart(legacyChartSlug('volatilite-2-ans'))?.slug).toBe('volatility-24-months')
    expect(legacyChartSlug('inconnu')).toBe('inconnu')
  })

  // nginx/default.conf n'est pas dans le contexte du build Docker du frontend (dossier frontend/ seul) : vérifié en local
  it('la configuration nginx a les redirections à jour (sinon : npm run redirects)', () => {
    const files = CONFIG_FILES.filter((file) => fs.existsSync(file))
    expect(files.length).toBeGreaterThan(0)
    for (const file of files) {
      const text = fs.readFileSync(file, 'utf8')
      expect(withRedirects(text), file).toBe(text)
    }
  })
})
