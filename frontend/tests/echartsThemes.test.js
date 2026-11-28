import { describe, expect, it } from 'vitest'
import { echartsTheme } from '../src/lib/echartsThemes.js'
import { chartInk } from '../src/lib/palette.js'
import { COLORS } from '../src/lib/theme.js'

describe('thèmes ECharts', () => {
  it('prend les couleurs de theme.js pour chaque mode', () => {
    for (const mode of ['light', 'dark']) {
      const theme = echartsTheme(mode)
      expect(theme.tooltip.backgroundColor).toBe(COLORS.paper[mode])
      expect(theme.textStyle.color).toBe(COLORS['ink-2'][mode])
      expect(theme.categoryAxis.axisLine.lineStyle.color).toBe(COLORS['line-strong'][mode])
    }
  })

  it("aucune couleur propre au mode clair ne reste dans le thème sombre", () => {
    const dark = JSON.stringify(echartsTheme('dark')).toLowerCase()
    const light = Object.values(chartInk('light')).filter((value) => !Object.values(chartInk('dark')).includes(value))
    for (const value of light) expect(dark).not.toContain(value.toLowerCase())
  })

  it("chartInk sans argument suit le mode actif (clair dans les tests)", () => {
    expect(chartInk()).toEqual(chartInk('light'))
  })
})
