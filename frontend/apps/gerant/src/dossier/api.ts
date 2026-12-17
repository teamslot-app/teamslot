import type { VenueComponents } from '@teamslot/shared'
import { api } from '@teamslot/ui/api'

/** SCRUM-146 — appels du dossier de terrain (contrat docs/api/venue.yaml, routes /api/v1/venue-applications/me). */
export type Dossier = VenueComponents['schemas']['VenueApplication']
export type Brouillon = VenueComponents['schemas']['VenueApplicationDraft']
export type PhotoDossier = VenueComponents['schemas']['VenueApplicationPhoto']
export type Patente = VenueComponents['schemas']['PatenteInfo']
export type Montant = VenueComponents['schemas']['Money']

/** Erreur du serveur au format Problem Details (RFC 9457). status 0 : le réseau ne répond pas. */
export type Probleme = { status: number; type?: string; detail?: string; missing?: string[] }

export type Resultat<T> = { ok: true; data: T } | { ok: false; probleme: Probleme }

const ETATS: readonly Dossier['status'][] = ['BROUILLON', 'EN_ATTENTE', 'VALIDE', 'REFUSE']

/** Le dossier reçu a-t-il bien la forme du contrat ? On n'affiche jamais une réponse qu'on ne comprend pas. */
export function estDossier(valeur: unknown): valeur is Dossier {
  if (typeof valeur !== 'object' || valeur === null) return false
  const v = valeur as Partial<Dossier>
  return typeof v.id === 'string' && ETATS.includes(v.status as Dossier['status']) && Array.isArray(v.photos)
}

function probleme(status: number, corps: unknown): Probleme {
  const p = (typeof corps === 'object' && corps !== null ? corps : {}) as Record<string, unknown>
  const type = typeof p.type === 'string' ? p.type.split('/').pop() : undefined
  return {
    status,
    type,
    detail: typeof p.detail === 'string' ? p.detail : undefined,
    missing: Array.isArray(p.missing) ? p.missing.filter((m): m is string => typeof m === 'string') : undefined,
  }
}

type Reponse = { data?: unknown; error?: unknown; response: Response }

async function appeler<T>(appel: () => Promise<Reponse>, valide: (d: unknown) => d is T): Promise<Resultat<T>> {
  try {
    const { data, error, response } = await appel()
    if (!response.ok) return { ok: false, probleme: probleme(response.status, error) }
    if (!valide(data)) return { ok: false, probleme: { status: response.status, type: 'reponse-inattendue' } }
    return { ok: true, data }
  } catch {
    return { ok: false, probleme: { status: 0 } }
  }
}

const estObjet = (d: unknown): d is object => typeof d === 'object' && d !== null
const toujours = (d: unknown): d is undefined => d === undefined || d === null || d === ''

/** Le fichier part tel quel en multipart/form-data, champ « file » (le navigateur écrit la frontière). */
const enFormulaire = (fichier: File) => () => {
  const formulaire = new FormData()
  formulaire.append('file', fichier)
  return formulaire
}

export const dossierApi = {
  lire: () => appeler(() => api.venue.GET('/api/v1/venue-applications/me'), estDossier),

  enregistrer: (brouillon: Brouillon) =>
    appeler(() => api.venue.PUT('/api/v1/venue-applications/me', { body: brouillon }), estDossier),

  ajouterPhoto: (fichier: File) =>
    appeler(
      () =>
        api.venue.POST('/api/v1/venue-applications/me/photos', {
          // le type généré pour un fichier binaire est « string » : le vrai fichier passe par bodySerializer
          body: { file: '' },
          bodySerializer: enFormulaire(fichier),
        }),
      (d: unknown): d is PhotoDossier => estObjet(d) && typeof (d as PhotoDossier).id === 'string',
    ),

  retirerPhoto: (photoId: string) =>
    appeler(
      () =>
        api.venue.DELETE('/api/v1/venue-applications/me/photos/{photoId}', { params: { path: { photoId } } }),
      toujours,
    ),

  deposerPatente: (fichier: File) =>
    appeler(
      () =>
        api.venue.PUT('/api/v1/venue-applications/me/patente', {
          body: { file: '' },
          bodySerializer: enFormulaire(fichier),
        }),
      (d: unknown): d is Patente => estObjet(d) && typeof (d as Patente).contentType === 'string',
    ),

  envoyer: () => appeler(() => api.venue.POST('/api/v1/venue-applications/me/submit'), estDossier),
}

/** Message lisible pour une erreur du serveur (jamais le corps brut). */
export function messageProbleme(p: Probleme): string {
  if (p.status === 0) return 'Le serveur ne répond pas. Vérifie ta connexion puis réessaie.'
  if (p.status === 503) return "L'envoi des fichiers est momentanément indisponible. Réessaie dans quelques minutes."
  if (p.status === 400) return p.detail ?? 'Une information a été refusée par le serveur.'
  if (p.type === 'application-not-editable')
    return 'Ton dossier a déjà été envoyé : il ne peut plus être modifié pendant la vérification.'
  return 'Une erreur est survenue. Réessaie dans un instant.'
}
