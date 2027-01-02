import { api } from '../api'
import { formatJour } from '../format'
import { trouverTerrain } from '../terrains/donnees'

/** « Five Guéliz · samedi 2 janvier » pour une discussion. « Match » si le terrain ou la date est inconnu. */
export async function titreDuMatch(matchId: string, dateParDefaut?: string): Promise<string> {
  let nom = 'Match'
  let date = dateParDefaut
  try {
    const { data } = await api().match.GET('/api/v1/matches/{id}', {
      params: { path: { id: matchId } },
    })
    date = data?.startsAt ?? date
    const terrain = data?.venueId ? await trouverTerrain(data.venueId) : null
    if (terrain && terrain !== 'inconnu') nom = terrain.name
  } catch {
    // La discussion reste accessible sans le nom du terrain.
  }
  return date ? `${nom} · ${formatJour(date)}` : nom
}
