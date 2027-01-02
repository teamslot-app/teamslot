// Règles reprises de frontend/apps/teamslot/src/pages/Reservation.tsx (SCRUM-153) : à déplacer dans @teamslot/shared.
import type { Api } from '@teamslot/shared'

import { api } from '../api'
import { INDISPONIBLE } from '../matchs/commun'
import { payerEnLigne } from '../matchs/paiementEnLigne'
import type { Montant } from './donnees'

export { INDISPONIBLE }

/** Prix calculé par le serveur. statut 0 : le serveur n'a pas répondu. */
export type Prix = { statut: number; total: Montant | null; supplement: Montant | null }

export type ResultatReservation =
  { type: 'ok'; matchId: string } | { type: 'erreur'; message: string }

export type ResultatPaiement =
  { type: 'ok' } | { type: 'stripe' } | { type: 'pas-pret' } | { type: 'erreur'; message: string }

/** Messages repris du web (SCRUM-97 pour les deux 409). */
export function messageReservation(statut: number, erreur: unknown): string {
  if (statut === 409) {
    const type = (erreur as { type?: unknown } | null | undefined)?.type
    return typeof type === 'string' && type.endsWith('/slot-already-started')
      ? 'Ce créneau a déjà commencé : choisis-en un autre.'
      : "Ce créneau vient d'être réservé par quelqu'un d'autre : choisis-en un autre."
  }
  if (statut === 404) return "Ce créneau n'existe plus."
  if (statut === 400) return 'Réservation invalide : choisis un autre créneau.'
  return INDISPONIBLE
}

export function messagePaiement(statut: number): string {
  if (statut === 409)
    return 'Ce match est déjà réglé, ou ce mode de paiement est refusé par le terrain.'
  if (statut === 403) return "Seul l'organisateur du match peut le régler."
  return INDISPONIBLE
}

/** GET /api/v1/venues/{id}/price : total et supplément des équipements choisis. */
export async function calculerPrix(
  terrainId: string,
  slotId: string,
  equipements: string[],
  client: Api = api(),
): Promise<Prix> {
  try {
    const { data, response } = await client.venue.GET('/api/v1/venues/{id}/price', {
      params: { path: { id: terrainId }, query: { slot: slotId, equipment: equipements } },
    })
    return {
      statut: response.status,
      total: data?.total ?? null,
      supplement: data?.equipmentTotal ?? null,
    }
  } catch {
    return { statut: 0, total: null, supplement: null }
  }
}

/** POST /api/v1/matches. Aucun montant n'est envoyé : le serveur recalcule le prix lui-même. */
export async function reserverCreneau(
  slotId: string,
  equipements: string[],
  client: Api = api(),
): Promise<ResultatReservation> {
  try {
    const { data, error, response } = await client.match.POST('/api/v1/matches', {
      body: { slotId, equipmentIds: equipements.length > 0 ? equipements : undefined },
    })
    if (data) return { type: 'ok', matchId: data.id }
    return { type: 'erreur', message: messageReservation(response.status, error) }
  } catch {
    return { type: 'erreur', message: INDISPONIBLE }
  }
}

/**
 * En ligne : page Stripe (« stripe », le match n'est pas encore réglé) ou paiement simulé, voir payerEnLigne.
 * Sur place : POST /on-site. Jamais de corps, donc jamais de montant.
 * 404 : payment-service crée le paiement à la réception de match.created, quelques secondes plus tard.
 */
export async function payerMatch(
  matchId: string,
  mode: 'online' | 'on-site',
  client: Api = api(),
): Promise<ResultatPaiement> {
  try {
    const options = { params: { path: { matchId } } }
    const { redirige, response } =
      mode === 'online'
        ? await payerEnLigne(matchId, client)
        : {
            redirige: false,
            ...(await client.payment.POST('/api/v1/payments/{matchId}/on-site', options)),
          }
    if (redirige) return { type: 'stripe' }
    if (response.ok) return { type: 'ok' }
    if (response.status === 404) return { type: 'pas-pret' }
    return { type: 'erreur', message: messagePaiement(response.status) }
  } catch {
    return { type: 'erreur', message: INDISPONIBLE }
  }
}
