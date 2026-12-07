import { useEffect, useState } from 'react'
import { espaceApi, messageRefus, type DossierValide } from './appels'

export type MonTerrain =
  | { etat: 'chargement' }
  | { etat: 'erreur'; message: string }
  /** Le jeton porte VENUE_MANAGER mais le dossier n'est pas (ou plus) validé : rien à gérer. */
  | { etat: 'sans-terrain' }
  | { etat: 'pret'; venueId: string; dossier: DossierValide }

/**
 * Le terrain du gérant connecté. Il n'existe pas de route « mon terrain » : le terrain est créé à la validation du
 * dossier (SCRUM-137), et GET /api/v1/venue-applications/me donne son identifiant (venueId) quand le dossier est VALIDE.
 */
export function useMonTerrain(): MonTerrain {
  const [terrain, setTerrain] = useState<MonTerrain>({ etat: 'chargement' })
  useEffect(() => {
    let actif = true
    espaceApi.monDossier().then((r) => {
      if (!actif) return
      if (!r.ok) setTerrain(r.refus.status === 404 ? { etat: 'sans-terrain' } : { etat: 'erreur', message: messageRefus(r.refus) })
      else if (r.data.status !== 'VALIDE' || !r.data.venueId) setTerrain({ etat: 'sans-terrain' })
      else setTerrain({ etat: 'pret', venueId: r.data.venueId, dossier: r.data })
    })
    return () => {
      actif = false
    }
  }, [])
  return terrain
}
