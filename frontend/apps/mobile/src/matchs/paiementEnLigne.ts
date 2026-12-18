import { Linking } from 'react-native'

import { api } from '../api'

function stripeNonConfigure(error: unknown): boolean {
  const type = (error as { type?: unknown } | undefined)?.type
  return typeof type === 'string' && type.endsWith('/checkout-not-available')
}

/**
 * Payer en ligne, comme le web (matchs/paiementEnLigne.ts) : ouvre la page Stripe Checkout (mode test) dans le
 * navigateur quand le serveur a une clé Stripe, sinon garde le paiement simulé. Seul le webhook signé confirme le
 * paiement : au retour dans l'app, « Actualiser » relit le statut.
 */
export async function payerEnLigne(
  matchId: string,
): Promise<{ error?: unknown; response: Response }> {
  const client = api()
  const p = { params: { path: { matchId } } }
  const session = await client.payment.POST('/api/v1/payments/{matchId}/checkout', p)
  if (session.data) {
    await Linking.openURL(session.data.checkoutUrl)
    return { response: session.response }
  }
  if (session.response.status === 409 && stripeNonConfigure(session.error)) {
    return client.payment.POST('/api/v1/payments/{matchId}/online', p)
  }
  return { error: session.error, response: session.response }
}
