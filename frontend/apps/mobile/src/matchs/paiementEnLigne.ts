import type { Api } from '@teamslot/shared'
import { Linking } from 'react-native'

import { api } from '../api'

function stripeNonConfigure(error: unknown): boolean {
  const type = (error as { type?: unknown } | undefined)?.type
  return typeof type === 'string' && type.endsWith('/checkout-not-available')
}

/**
 * Payer en ligne, comme le web (matchs/paiementEnLigne.ts) : ouvre la page Stripe Checkout (mode test) dans le
 * navigateur quand le serveur a une clé Stripe (redirige : true), sinon garde le paiement simulé. Seul le serveur
 * confirme le paiement, après vérification auprès de Stripe : au retour dans l'app, la page du match relit le statut.
 */
export async function payerEnLigne(
  matchId: string,
  client: Api = api(),
): Promise<{ redirige: boolean; error?: unknown; response: Response }> {
  const p = { params: { path: { matchId } } }
  const session = await client.payment.POST('/api/v1/payments/{matchId}/checkout', p)
  if (session.data) {
    await Linking.openURL(session.data.checkoutUrl)
    return { redirige: true, response: session.response }
  }
  if (session.response.status === 409 && stripeNonConfigure(session.error)) {
    const simule = await client.payment.POST('/api/v1/payments/{matchId}/online', p)
    return { redirige: false, error: simule.error, response: simule.response }
  }
  return { redirige: false, error: session.error, response: session.response }
}
