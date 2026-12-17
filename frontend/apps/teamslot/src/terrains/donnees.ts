import type { VenueComponents } from '@teamslot/shared'
import { api } from '@teamslot/ui/api'

type Venue = VenueComponents['schemas']['Venue']
export type Montant = VenueComponents['schemas']['Money']
export type Creneau = VenueComponents['schemas']['Slot']
export type Equipement = { id: string; name: string; supplement: Montant }
export type Terrain = {
  id: string
  name: string
  prixHeure: Montant
  acceptsOnSitePayment: boolean
  equipment: Equipement[]
  /** Annulation gratuite jusqu'à N heures avant le match (absent : pas de règle annoncée). */
  annulationGratuiteHeures?: number
}

/**
 * SCRUM-153 : données des terrains, reprises de apps/web (SCRUM-138). Tous les prix viennent du serveur ;
 * aucun terrain n'est écrit en dur (la liste de démo de apps/web n'est pas reprise).
 */
const versTerrain = (v: Venue): Terrain => ({
  id: v.id,
  name: v.name,
  prixHeure: v.pricePerHour,
  acceptsOnSitePayment: v.acceptsOnSitePayment,
  equipment: (v.equipment ?? []).map((e) => ({ id: e.id, name: e.name, supplement: e.extraPrice })),
  annulationGratuiteHeures: v.cancellationPolicy?.freeCancellationHours,
})

// Terrains déjà reçus : une page de créneaux ouverte depuis la liste n'a pas à les redemander.
const connus = new Map<string, Terrain>()

/** Terrains publiés (GET /api/v1/venues, 50 au plus, triés par nom). null en cas d'erreur. */
export async function listerTerrains(): Promise<Terrain[] | null> {
  try {
    const { data } = await api.venue.GET('/api/v1/venues', { params: { query: { size: 50 } } })
    if (!data) return null
    const terrains = data.content.map(versTerrain)
    for (const t of terrains) connus.set(t.id, t)
    return terrains
  } catch {
    return null
  }
}

/**
 * Un terrain par son identifiant. Le contrat n'a pas de GET /venues/{id} : après un rechargement de la page,
 * on relit la liste. « inconnu » : terrain absent de la liste ; null : le serveur n'a pas répondu.
 */
export async function trouverTerrain(id: string): Promise<Terrain | 'inconnu' | null> {
  const connu = connus.get(id)
  if (connu) return connu
  const terrains = await listerTerrains()
  if (terrains === null) return null
  return terrains.find((t) => t.id === id) ?? 'inconnu'
}

/** Créneaux d'1 h d'un terrain pour une date (AAAA-MM-JJ). null en cas d'erreur. */
export async function listerCreneaux(terrainId: string, date: string): Promise<Creneau[] | null> {
  try {
    const { data } = await api.venue.GET('/api/v1/venues/{id}/slots', {
      params: { path: { id: terrainId }, query: { date } },
    })
    return data ?? null
  } catch {
    return null
  }
}

/** Réservé aux tests : repartir d'un cache vide. */
export function oublierTerrains() {
  connus.clear()
}
