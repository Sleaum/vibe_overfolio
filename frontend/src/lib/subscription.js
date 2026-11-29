// Page /abonnement : ce qu'elle montre selon l'abonnement du compte, et l'attente de l'activation après le paiement.
//
// L'état vient de GET /api/auth/me/ (lib/auth.js) : seul le webhook Stripe le change côté serveur (backend/billing).
// Le retour de Stripe sur /abonnement?checkout=success n'ouvre donc rien par lui-même : la page relit la session
// jusqu'à ce que le serveur dise « accès complet ».

/**
 * Situation du compte, pour la page d'abonnement.
 *
 *   trial        essai gratuit, le paiement annuel commencera à `date`
 *   trialEnding  essai gratuit résilié : accès jusqu'à `date`, sans paiement
 *   active       abonnement payé, renouvelé le `date`
 *   ending       abonnement résilié : accès jusqu'à `date`
 *   pastDue      renouvellement refusé, accès gardé quelques jours : carte à mettre à jour
 *   unpaid       renouvellement refusé, accès coupé : carte à mettre à jour (pas de nouvel abonnement)
 *   free         accès complet sans abonnement (propriétaire ou accès gratuit)
 *   member       pas d'accès complet : abonnement à prendre (`ended` : un abonnement a déjà existé)
 *
 * @param {{ authenticated: boolean, level: string, subscription: object | null }} session
 * @returns {{ kind: string, date?: string, ended?: boolean }}
 */
export function subscriptionState(session) {
  const sub = session.authenticated ? session.subscription : null
  if (sub?.paid) {
    if (sub.status === 'trialing') {
      const date = sub.trial_end || sub.current_period_end || ''
      return { kind: sub.cancel_at_period_end ? 'trialEnding' : 'trial', date }
    }
    if (sub.status === 'past_due') return { kind: 'pastDue' }
    return { kind: sub.cancel_at_period_end ? 'ending' : 'active', date: sub.current_period_end || '' }
  }
  if (sub && ['past_due', 'unpaid'].includes(sub.status)) return { kind: 'unpaid' }
  if (session.authenticated && session.level === 'full') return { kind: 'free' }
  return { kind: 'member', ended: Boolean(sub) }
}

/** Le portail client Stripe a quelque chose à montrer : le compte est déjà passé par le paiement. */
export const hasBillingAccount = (session) => Boolean(session.authenticated && session.subscription)

/**
 * Vrai pour une adresse de Stripe en https (checkout.stripe.com, billing.stripe.com) : le site n'ouvre aucune
 * autre adresse reçue pour le paiement.
 */
export function isStripeUrl(value) {
  try {
    const url = new URL(value)
    return url.protocol === 'https:' && (url.hostname === 'stripe.com' || url.hostname.endsWith('.stripe.com'))
  } catch {
    return false
  }
}

/**
 * Après le paiement : relit la session (`load`) jusqu'à l'accès complet, `tries` fois au plus, `delay` ms entre deux.
 * Le webhook de Stripe arrive en général en quelques secondes. Renvoie true une fois l'accès ouvert, false sinon.
 *
 * @param {{ load: () => Promise<{ level: string }>, tries?: number, delay?: number,
 *           sleep?: (ms: number) => Promise<void>, stopped?: () => boolean }} options
 */
export async function waitForActivation({
  load,
  tries = 15,
  delay = 2000,
  sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms)),
  stopped = () => false,
}) {
  for (let attempt = 0; attempt < tries; attempt += 1) {
    if (attempt > 0) await sleep(delay)
    if (stopped()) return false
    const current = await load()
    if (current?.level === 'full') return true
  }
  return false
}
