// Thèmes ECharts du site, clair et sombre, faits des couleurs de lib/theme.js (par chartInk de lib/palette.js).
// Enregistrés une fois (lib/echartsSetup.js) ; BaseChart.vue choisit celui du mode actif. Ils donnent aux graphiques
// leurs couleurs d'encre, de filets, d'axes et d'infobulles : les options de lib/charts/ n'en écrivent aucune, sauf
// quand un graphique s'écarte du thème (palette.chartInk(), lue au moment où l'option est construite).
// Les couleurs des séries ne sont pas dans le thème : elles ne changent pas d'un mode à l'autre (lib/palette.js).
// Le HTML des infobulles (chartTheme.tooltipHtml) n'est pas dessiné par ECharts : il prend les variables CSS du mode.

import { registerTheme } from 'echarts/core'
import { chartInk } from './palette.js'

export const THEME_NAMES = { light: 'overfolio-light', dark: 'overfolio-dark' }

/** Thème ECharts d'un mode ('light' ou 'dark'). */
export function echartsTheme(mode) {
  const c = chartInk(mode)
  // Axes de valeurs : trait et graduations gardent le gris d'ECharts, comme avant les thèmes ; les axes du bas
  // (catégories, dates, échelle logarithmique de Volatility) ont un trait de la couleur des filets.
  const axis = {
    axisLabel: { color: c.ink2 },
    splitLine: { lineStyle: { color: c.grid } },
    nameTextStyle: { color: c.ink2 },
  }
  const baseline = { ...axis, axisLine: { lineStyle: { color: c.axis } } }
  // Un filet de la couleur du fond sépare les parts, les barres empilées et les bulles. Barres et bulles n'en ont que
  // si le graphique leur donne une épaisseur : avec une couleur seule, ECharts en tracerait un. Les points des courbes
  // n'en ont pas ici (ECharts l'appliquerait aussi aux courbes qui n'en veulent pas) : chartInk().surface au besoin.
  const separated = { itemStyle: { borderColor: c.surface } }
  return {
    backgroundColor: 'transparent',
    textStyle: { color: c.ink2 },
    title: { textStyle: { color: c.ink }, subtextStyle: { color: c.ink2 } },
    legend: { textStyle: { color: c.ink2 } },
    tooltip: {
      backgroundColor: c.surface,
      borderColor: c.grid,
      textStyle: { color: c.ink },
      extraCssText: `border-radius:12px;box-shadow:0 8px 24px -8px ${c.tooltipShadow};`,
      axisPointer: {
        lineStyle: { color: c.axis },
        crossStyle: { color: c.axis },
        shadowStyle: { color: c.hoverShade },
      },
    },
    categoryAxis: baseline,
    timeAxis: baseline,
    logAxis: baseline,
    valueAxis: axis,
    dataZoom: {
      borderColor: c.grid,
      backgroundColor: c.surface,
      dataBackground: { lineStyle: { color: c.axis }, areaStyle: { color: c.grid } },
    },
    geo: { itemStyle: { areaColor: c.grid, borderColor: c.surface } },
    bar: { itemStyle: { borderColor: c.surface, borderWidth: 0 } },
    pie: { ...separated, label: { color: c.ink }, labelLine: { lineStyle: { color: c.ink2 } } },
    sunburst: separated,
    sankey: { ...separated, label: { color: c.ink } },
    scatter: { itemStyle: { borderColor: c.surface, borderWidth: 0 }, label: { color: c.ink2 } },
  }
}

export function registerThemes() {
  for (const [mode, name] of Object.entries(THEME_NAMES)) registerTheme(name, echartsTheme(mode))
}
