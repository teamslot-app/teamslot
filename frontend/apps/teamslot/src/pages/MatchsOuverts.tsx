import { useEffect, useId, useState } from 'react'
import type { MatchComponents } from '@teamslot/shared'
import { api } from '../api'
import { dateDuJour, formatHeure } from '../format'
import { INDISPONIBLE, messageServeur, useNomsTerrains } from '../matchs/commun'
import Alerte from '../ui/Alerte'
import { CLASSE_SAISIE } from '../ui/Champ'
import Info from '../ui/Info'

type MatchOuvert = MatchComponents['schemas']['OpenMatch']
type Resultat = { date: string; matchs: MatchOuvert[] | null }
// SCRUM-79 : état de la demande pour chaque match de la liste
type Demande = { type: 'envoi' } | { type: 'ok' } | { type: 'erreur'; message: string }

/**
 * SCRUM-118, repris de apps/web (SCRUM-154) : les matchs d'un jour qui cherchent des joueurs, et la demande pour
 * en rejoindre un. Le serveur ne renvoie aucun participant ; l'organisateur accepte ou non.
 */
export default function MatchsOuverts() {
  const [aujourdhui] = useState(dateDuJour)
  const [date, setDate] = useState(aujourdhui)
  const [resultat, setResultat] = useState<Resultat | null>(null)
  const [demandes, setDemandes] = useState<Record<string, Demande>>({})
  const noms = useNomsTerrains()
  const idDate = useId()

  useEffect(() => {
    if (!date) return
    let annule = false // une réponse en retard ne doit pas écraser celle de la date choisie ensuite
    api.match
      .GET('/api/v1/matches/open', { params: { query: { date } } })
      .then(({ data }) => {
        if (!annule) setResultat({ date, matchs: data ?? null })
      })
      .catch(() => {
        if (!annule) setResultat({ date, matchs: null })
      })
    return () => {
      annule = true
    }
  }, [date])

  async function demander(matchId: string) {
    if (demandes[matchId]?.type === 'envoi') return
    const fixer = (d: Demande) => setDemandes((avant) => ({ ...avant, [matchId]: d }))
    fixer({ type: 'envoi' })
    try {
      // Aucun corps : le serveur lit l'identité du joueur dans le jeton.
      const { error, response } = await api.match.POST('/api/v1/matches/{id}/join', {
        params: { path: { id: matchId } },
      })
      fixer(response.ok ? { type: 'ok' } : { type: 'erreur', message: messageServeur(response.status, error) })
    } catch {
      fixer({ type: 'erreur', message: INDISPONIBLE })
    }
  }

  const courant = resultat && resultat.date === date ? resultat : null
  const matchs = courant?.matchs ?? null

  return (
    <main className="mx-auto max-w-6xl px-5 py-12 sm:px-8">
      <h1 className="text-4xl font-extrabold tracking-tight text-papier">Matchs ouverts</h1>
      <p className="mt-3 max-w-md text-sauge">Des groupes cherchent des joueurs pour compléter leur match.</p>

      <div className="mt-8 flex flex-col gap-1.5">
        <label htmlFor={idDate} className="text-sm font-semibold text-papier">
          Date
        </label>
        <input
          id={idDate}
          type="date"
          value={date}
          min={aujourdhui}
          onChange={(e) => setDate(e.target.value)}
          className={`${CLASSE_SAISIE} w-56 border-sauge/35 hover:border-sauge/60`}
        />
      </div>

      <div className="mt-8" aria-live="polite">
        {!date && <p className="text-sauge">Choisis une date.</p>}
        {date && courant === null && <p className="text-sauge">Chargement…</p>}
        {courant && matchs === null && <Alerte>Impossible de charger les matchs. Réessaie dans un instant.</Alerte>}
        {matchs?.length === 0 && <p className="text-sauge">Aucun match ne cherche de joueurs ce jour-là.</p>}
      </div>

      {matchs && matchs.length > 0 && (
        <ul className="divide-y divide-sauge/15 border-y border-sauge/15">
          {matchs.map((m) => {
            const demande = demandes[m.id]
            return (
              <li key={m.id} className="flex flex-wrap items-center justify-between gap-x-6 gap-y-3 py-4">
                <span className="flex flex-col">
                  <span className="text-lg font-bold text-papier">
                    {formatHeure(m.startsAt)} · {noms.get(m.venueId) ?? 'Terrain'}
                  </span>
                  <span className="text-sm text-sauge">
                    {m.openSpots === 1 ? '1 place ouverte' : `${m.openSpots} places ouvertes`}
                  </span>
                </span>
                <span className="flex flex-col items-start gap-2 sm:items-end">
                  {demande?.type === 'ok' ? (
                    <Info>Demande envoyée : l’organisateur doit accepter.</Info>
                  ) : (
                    <button
                      type="button"
                      disabled={demande?.type === 'envoi'}
                      onClick={() => demander(m.id)}
                      className="bouton-principal disabled:opacity-50"
                    >
                      {demande?.type === 'envoi' ? 'Envoi…' : 'Demander à rejoindre'}
                    </button>
                  )}
                  {demande?.type === 'erreur' && <Alerte>{demande.message}</Alerte>}
                </span>
              </li>
            )
          })}
        </ul>
      )}
    </main>
  )
}
