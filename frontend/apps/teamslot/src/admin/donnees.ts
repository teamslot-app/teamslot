import type { VenueComponents } from '@teamslot/shared'
import { api } from '@teamslot/ui/api'

/**
 * SCRUM-162 : accès aux routes administrateur de venue-service (SCRUM-137, docs/api/venue.yaml).
 * Les réponses ne contiennent aucune donnée personnelle du propriétaire : seulement son identifiant.
 */
export type ResumeDossier = VenueComponents['schemas']['AdminVenueApplicationSummary']
export type DossierAdmin = VenueComponents['schemas']['AdminVenueApplication']

/** Pourquoi un appel n'a pas abouti, pour afficher un message utile. */
export type Echec =
  | 'interdit' // 403 : pas administrateur, ou son propre dossier
  | 'introuvable' // 404 : dossier inexistant ou jamais envoyé
  | 'deja-juge' // 409 : le dossier n'est plus EN_ATTENTE
  | 'invalide' // 400 : motif manquant ou hors des longueurs
  | 'erreur' // réseau, serveur

export type Resultat<T> = { ok: true; valeur: T } | { ok: false; echec: Echec }

/** Longueurs du motif de refus imposées par le contrat (VenueApplicationRejection). */
export const MOTIF_MIN = 10
export const MOTIF_MAX = 500

function echecDe(status: number | undefined): Echec {
  switch (status) {
    case 403:
      return 'interdit'
    case 404:
      return 'introuvable'
    case 409:
      return 'deja-juge'
    case 400:
      return 'invalide'
    default:
      return 'erreur'
  }
}

/** Dossiers en attente, du plus ancien envoi au plus récent (premier envoyé, premier jugé). */
export async function listerDossiers(): Promise<Resultat<ResumeDossier[]>> {
  try {
    const { data, response } = await api.venue.GET('/api/v1/admin/venue-applications', {
      params: { query: { size: 50 } },
    })
    if (!data) return { ok: false, echec: echecDe(response.status) }
    return { ok: true, valeur: data.content.filter((d) => d.status === 'EN_ATTENTE') }
  } catch {
    return { ok: false, echec: 'erreur' }
  }
}

/** Un dossier complet, avec des liens présignés de quelques minutes pour les photos et la patente. */
export async function lireDossier(id: string): Promise<Resultat<DossierAdmin>> {
  try {
    const { data, response } = await api.venue.GET('/api/v1/admin/venue-applications/{id}', {
      params: { path: { id } },
    })
    if (!data) return { ok: false, echec: echecDe(response.status) }
    return { ok: true, valeur: data }
  } catch {
    return { ok: false, echec: 'erreur' }
  }
}

/** Valider : publie le terrain ; identity-service donne alors le rôle gérant au propriétaire. */
export async function validerDossier(id: string): Promise<Resultat<null>> {
  try {
    const { response } = await api.venue.POST('/api/v1/admin/venue-applications/{id}/approve', {
      params: { path: { id } },
    })
    return response.ok ? { ok: true, valeur: null } : { ok: false, echec: echecDe(response.status) }
  } catch {
    return { ok: false, echec: 'erreur' }
  }
}

/** Refuser avec un motif que le propriétaire lira pour corriger son dossier. */
export async function refuserDossier(id: string, motif: string): Promise<Resultat<null>> {
  try {
    const { response } = await api.venue.POST('/api/v1/admin/venue-applications/{id}/reject', {
      params: { path: { id } },
      body: { motif },
    })
    return response.ok ? { ok: true, valeur: null } : { ok: false, echec: echecDe(response.status) }
  } catch {
    return { ok: false, echec: 'erreur' }
  }
}
