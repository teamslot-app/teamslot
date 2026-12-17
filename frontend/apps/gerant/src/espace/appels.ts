import type { PaymentComponents, VenueComponents } from '@teamslot/shared'
import { api } from '@teamslot/ui/api'

/**
 * SCRUM-141 — appels de l'espace gérant. Le serveur décide de tout (rôle VENUE_MANAGER et propriétaire = sub du
 * JWT vérifié) : le front ne fait qu'afficher clairement ses refus (403 « ce n'est pas ton terrain », 409…).
 */
export type DossierValide = VenueComponents['schemas']['VenueApplication']
export type Creneau = VenueComponents['schemas']['Slot']
export type Reservation = VenueComponents['schemas']['VenueReservation']
export type Paiement = PaymentComponents['schemas']['Payment']

export type Refus = { status: number; type?: string; detail?: string }
export type Resultat<T> = { ok: true; data: T } | { ok: false; refus: Refus }

type Reponse = { data?: unknown; error?: unknown; response: Response }

async function appeler<T>(appel: () => Promise<Reponse>): Promise<Resultat<T>> {
  try {
    const { data, error, response } = await appel()
    if (response.ok) return { ok: true, data: data as T }
    const corps = (typeof error === 'object' && error !== null ? error : {}) as Record<string, unknown>
    return {
      ok: false,
      refus: {
        status: response.status,
        type: typeof corps.type === 'string' ? corps.type.split('/').pop() : undefined,
        detail: typeof corps.detail === 'string' ? corps.detail : undefined,
      },
    }
  } catch {
    return { ok: false, refus: { status: 0 } }
  }
}

/** Message affiché pour un refus du serveur (jamais le corps brut). */
export function messageRefus(r: Refus): string {
  if (r.status === 0) return 'Le serveur ne répond pas. Vérifie ta connexion puis réessaie.'
  if (r.status === 403) return 'Ce n’est pas ton terrain : cette action est réservée à son gérant.'
  if (r.status === 404) return 'Introuvable.'
  if (r.status === 400) return r.detail ?? 'Une information a été refusée par le serveur.'
  return 'Une erreur est survenue. Réessaie dans un instant.'
}

export const espaceApi = {
  /** Le terrain naît de la validation du dossier (SCRUM-137) : son identifiant est venueId du dossier VALIDE. */
  monDossier: () => appeler<DossierValide>(() => api.venue.GET('/api/v1/venue-applications/me')),

  creneaux: (venueId: string, date: string) =>
    appeler<Creneau[]>(() =>
      api.venue.GET('/api/v1/venues/{id}/slots', { params: { path: { id: venueId }, query: { date } } }),
    ),

  publierCreneaux: (venueId: string, starts: string[]) =>
    appeler<Creneau[]>(() =>
      api.venue.POST('/api/v1/venues/{id}/slots', { params: { path: { id: venueId } }, body: { starts } }),
    ),

  reservations: (venueId: string, date: string) =>
    appeler<Reservation[]>(() =>
      api.venue.GET('/api/v1/venues/{id}/reservations', { params: { path: { id: venueId }, query: { date } } }),
    ),

  confirmerEncaissement: (matchId: string) =>
    appeler<Paiement>(() =>
      api.payment.POST('/api/v1/payments/{matchId}/collected', { params: { path: { matchId } } }),
    ),
}
