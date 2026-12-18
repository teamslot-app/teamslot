import type { PaymentComponents } from '@teamslot/shared'
import { api } from '@teamslot/ui/api'

type Paiement = PaymentComponents['schemas']['Payment']

/** Navigation vers la page Stripe, isolée pour les tests. */
export const navigateur = {
  aller(url: string) {
    window.location.assign(url)
  },
}

function stripeNonConfigure(error: unknown): boolean {
  const type = (error as { type?: unknown } | undefined)?.type
  return typeof type === 'string' && type.endsWith('/checkout-not-available')
}

/**
 * Payer en ligne : ouvre la page Stripe Checkout (mode test) quand le serveur a une clé Stripe, sinon garde le
 * paiement simulé. Le paiement n'est confirmé que par le webhook signé, jamais par le retour du navigateur.
 */
export async function payerEnLigne(
  matchId: string,
): Promise<{ redirige: boolean; data?: Paiement; error?: unknown; response: Response }> {
  const p = { params: { path: { matchId } } }
  const session = await api.payment.POST('/api/v1/payments/{matchId}/checkout', p)
  if (session.data) {
    navigateur.aller(session.data.checkoutUrl)
    return { redirige: true, response: session.response }
  }
  if (session.response.status === 409 && stripeNonConfigure(session.error)) {
    const simule = await api.payment.POST('/api/v1/payments/{matchId}/online', p)
    return { redirige: false, ...simule }
  }
  return { redirige: false, error: session.error, response: session.response }
}

/** Retour de la page Stripe (?paiement=ok ou ?paiement=annule). */
export type RetourStripe = 'ok' | 'annule' | null

export function lireRetourStripe(recherche: string): RetourStripe {
  const valeur = new URLSearchParams(recherche).get('paiement')
  return valeur === 'ok' || valeur === 'annule' ? valeur : null
}
