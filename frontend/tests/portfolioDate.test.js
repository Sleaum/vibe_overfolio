import { describe, expect, it } from 'vitest'
import { isPortfolioDateStale, localToday } from '../src/lib/portfolioDate.js'

describe('date des positions de l’en-tête', () => {
  it('donne le jour local', () => {
    expect(localToday(new Date(2026, 11, 8, 0, 5))).toBe('2026-12-08')
  })

  it('propose d’actualiser seulement pour une date plus ancienne que le jour', () => {
    expect(isPortfolioDateStale('2026-12-07', '2026-12-08')).toBe(true)
    expect(isPortfolioDateStale('2026-12-08', '2026-12-08')).toBe(false)
    expect(isPortfolioDateStale('2026-12-09', '2026-12-08')).toBe(false)
    expect(isPortfolioDateStale('', '2026-12-08')).toBe(false)
  })
})
