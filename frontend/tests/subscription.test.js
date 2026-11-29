import { describe, expect, it, vi } from 'vitest'
import { hasBillingAccount, isStripeUrl, subscriptionState, waitForActivation } from '../src/lib/subscription.js'

const signedIn = (level, subscription = null) => ({ authenticated: true, level, subscription })
const sub = (status, extra = {}) => ({
  status,
  paid: ['active', 'trialing'].includes(status),
  current_period_end: '2027-11-29T10:00:00+00:00',
  trial_end: null,
  cancel_at_period_end: false,
  ...extra,
})

describe('subscriptionState', () => {
  it('essai gratuit : date de fin de l’essai, résilié ou non', () => {
    const trial = sub('trialing', { trial_end: '2026-12-29T10:00:00+00:00' })
    expect(subscriptionState(signedIn('full', trial))).toEqual({ kind: 'trial', date: '2026-12-29T10:00:00+00:00' })
    expect(subscriptionState(signedIn('full', { ...trial, cancel_at_period_end: true })).kind).toBe('trialEnding')
  })

  it('abonnement payé : renouvellement, ou fin d’accès s’il est résilié', () => {
    expect(subscriptionState(signedIn('full', sub('active')))).toEqual({ kind: 'active', date: '2027-11-29T10:00:00+00:00' })
    expect(subscriptionState(signedIn('full', sub('active', { cancel_at_period_end: true }))).kind).toBe('ending')
  })

  it('paiement refusé : accès gardé quelques jours, puis coupé sans proposer un second abonnement', () => {
    expect(subscriptionState(signedIn('full', sub('past_due', { paid: true }))).kind).toBe('pastDue')
    expect(subscriptionState(signedIn('member', sub('past_due', { paid: false }))).kind).toBe('unpaid')
    expect(subscriptionState(signedIn('member', sub('unpaid'))).kind).toBe('unpaid')
  })

  it('accès complet sans abonnement (propriétaire, accès gratuit)', () => {
    expect(subscriptionState(signedIn('full'))).toEqual({ kind: 'free' })
    expect(subscriptionState(signedIn('full', sub('canceled'))).kind).toBe('free')
  })

  it('membre : abonnement à prendre, en disant s’il a déjà existé', () => {
    expect(subscriptionState(signedIn('member'))).toEqual({ kind: 'member', ended: false })
    expect(subscriptionState(signedIn('member', sub('canceled')))).toEqual({ kind: 'member', ended: true })
  })

  it('sans session, aucun abonnement n’est montré', () => {
    expect(subscriptionState({ authenticated: false, level: '', subscription: sub('active') }).kind).toBe('member')
    expect(hasBillingAccount({ authenticated: false, subscription: sub('active') })).toBe(false)
    expect(hasBillingAccount(signedIn('member', sub('canceled')))).toBe(true)
    expect(hasBillingAccount(signedIn('member'))).toBe(false)
  })
})

describe('isStripeUrl', () => {
  it('suit seulement les pages de Stripe en https', () => {
    expect(isStripeUrl('https://checkout.stripe.com/c/pay/cs_test_1')).toBe(true)
    expect(isStripeUrl('https://billing.stripe.com/p/session/1')).toBe(true)
    expect(isStripeUrl('http://checkout.stripe.com/c/pay/cs_test_1')).toBe(false)
    expect(isStripeUrl('https://checkout.stripe.com.example.org/')).toBe(false)
    expect(isStripeUrl('https://evilstripe.com/')).toBe(false)
    expect(isStripeUrl('javascript:alert(1)')).toBe(false)
    expect(isStripeUrl('/abonnement')).toBe(false)
    expect(isStripeUrl(undefined)).toBe(false)
  })
})

describe('waitForActivation', () => {
  const sleep = vi.fn(() => Promise.resolve())

  it('relit la session jusqu’à l’accès complet', async () => {
    const levels = ['member', 'member', 'full']
    const load = vi.fn(async () => ({ level: levels.shift() }))
    await expect(waitForActivation({ load, sleep, tries: 5 })).resolves.toBe(true)
    expect(load).toHaveBeenCalledTimes(3)
  })

  it('abandonne après le nombre d’essais prévu', async () => {
    const load = vi.fn(async () => ({ level: 'member' }))
    await expect(waitForActivation({ load, sleep, tries: 4 })).resolves.toBe(false)
    expect(load).toHaveBeenCalledTimes(4)
  })

  it('s’arrête quand on quitte la page', async () => {
    const load = vi.fn(async () => ({ level: 'member' }))
    let calls = 0
    await expect(waitForActivation({ load, sleep, tries: 10, stopped: () => ++calls > 2 })).resolves.toBe(false)
    expect(load).toHaveBeenCalledTimes(2)
  })
})
