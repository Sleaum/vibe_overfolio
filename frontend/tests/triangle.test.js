import { describe, expect, it } from 'vitest'
import { FAMILIES, buildTriangle, familyOf, toPoint } from '../src/lib/charts/triangle.js'

const table = (rows) => ({
  name: 'portfolio',
  columns: ['Asset', 'Sub Asset', 'Account', 'Instrument', 'Assets Master Currency'],
  rows: rows.map(([asset, sub, account, instrument, value]) => ({
    Asset: asset,
    'Sub Asset': sub,
    Account: account,
    Instrument: instrument,
    'Assets Master Currency': value,
  })),
})

describe('triangle rendement, sécurité, liquidité', () => {
  it('chaque famille a des parts qui font 1, dans le triangle', () => {
    for (const family of FAMILIES) {
      expect(family.r + family.s + family.l, family.key).toBeCloseTo(1)
      const [x, y] = toPoint(family)
      expect(y).toBeGreaterThanOrEqual(0)
      expect(x).toBeGreaterThanOrEqual(y / Math.sqrt(3) - 1e-9)
      expect(x).toBeLessThanOrEqual(1 - y / Math.sqrt(3) + 1e-9)
    }
  })

  it('range les lignes par famille', () => {
    expect(familyOf({ asset: 'public equity', account: 'cto' })).toBe('equity')
    expect(familyOf({ asset: 'public equity', account: 'per' })).toBe('equityLocked')
    expect(familyOf({ asset: 'public equity', account: 'pea' })).toBe('equity')
    expect(familyOf({ asset: 'fiat', subAsset: 'euro', account: 'livret:LEP' })).toBe('cash')
    expect(familyOf({ asset: 'real estate', subAsset: 'euro', account: 'rp' })).toBe('realEstate')
    expect(familyOf({ asset: 'real estate', subAsset: 'scpi' })).toBe('scpi')
    expect(familyOf({ asset: 'obligations', subAsset: 'court terme' })).toBe('bondShort')
    expect(familyOf({ asset: 'bond', subAsset: 'government 10y' })).toBe('bondLong')
    expect(familyOf({ asset: 'commodity', subAsset: 'gold' })).toBe('gold')
    expect(familyOf({ asset: 'commodity', subAsset: 'corn' })).toBe('commodity')
    expect(familyOf({ asset: 'crypto', subAsset: 'bitcoin' })).toBe('crypto')
    expect(familyOf({ asset: 'exotic', subAsset: 'collectible' })).toBe('collectible')
    expect(familyOf({ asset: 'managed futures' })).toBe('alternative')
    expect(familyOf({ asset: 'depreciating', subAsset: 'vehicule' })).toBe('excluded')
    expect(familyOf({ asset: 'mystère' })).toBeNull()
  })

  it('barycentre pondéré par les montants, véhicules à part', () => {
    const model = buildTriangle(
      table([
        ['fiat', 'euro', 'livret', 'livret A', 300],
        ['crypto', 'bitcoin', 'wallet', 'bitcoin', 100],
        ['depreciating', 'vehicule', 'vehicule', 'voiture', 1000],
        ['fiat', 'euro', 'cto', 'investment pool', -50], // dette : ignorée
      ]),
    )
    const cash = FAMILIES.find((family) => family.key === 'cash')
    const crypto = FAMILIES.find((family) => family.key === 'crypto')
    expect(model.barycenter.r).toBeCloseTo(0.75 * cash.r + 0.25 * crypto.r)
    expect(model.barycenter.s).toBeCloseTo(0.75 * cash.s + 0.25 * crypto.s)
    expect(model.barycenter.r + model.barycenter.s + model.barycenter.l).toBeCloseTo(1)
    expect(model.excluded).toEqual(['Depreciating'])
    expect(model.points.filter((point) => point.held).map((point) => point.key)).toEqual(['cash', 'crypto'])
    expect(JSON.stringify(model.points)).not.toContain('"value"') // aucun montant ne sort
  })
})
