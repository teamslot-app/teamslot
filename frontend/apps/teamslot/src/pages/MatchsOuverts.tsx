import { useEffect, useState } from 'react'
import type { MatchComponents } from '@teamslot/shared'
import { api } from '@teamslot/ui/api'
import { dateDuJour, formatHeure } from '../format'
import { INDISPONIBLE, messageServeur, useNomsTerrains } from '../matchs/commun'
import Alerte from '@teamslot/ui/ui/Alerte'
import BandeauJours from '../ui/BandeauJours'
import EnTetePage, { Chiffre } from '@teamslot/ui/ui/EnTetePage'
import Info from '@teamslot/ui/ui/Info'

type MatchOuvert = MatchComponents['schemas']['OpenMatch']
type Resultat = { date: string; matchs: MatchOuvert[] | null }
// SCRUM-79 : état de la demande pour chaque match de la liste
type Demande = { type: 'envoi' } | { type: 'ok' } | { type: 'erreur'; message: string }

/**
 * SCRUM-118, repris de apps/web (SCRUM-154), style « tableau d'affichage » : les matchs d'un jour qui cherchent des joueurs, et la demande pour
 * en rejoindre un. Le serveur ne renvoie aucun participant ; l'organisateur accepte ou non.
 */
export default function MatchsOuverts() {
  const [aujourdhui] = useState(dateDuJour)
  const [date, setDate] = useState(aujourdhui)
  const [resultat, setResultat] = useState<Resultat | null>(null)
  const [demandes, setDemandes] = useState<Record<string, Demande>>({})
  const noms = useNomsTerrains()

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
  const places = matchs?.reduce((total, m) => total + m.openSpots, 0) ?? 0

  return (
    <main className="mx-auto max-w-6xl px-5 py-12 sm:px-8 sm:py-16">
      <EnTetePage
        surtitre="Rejoins une équipe"
        titre="Matchs ouverts"
        accroche="Des groupes cherchent des joueurs pour compléter leur match."
        chiffres={
          matchs &&
          matchs.length > 0 && (
            <>
              <Chiffre valeur={String(matchs.length)} legende={matchs.length > 1 ? 'matchs ce jour' : 'match ce jour'} />
              <Chiffre valeur={String(places)} legende={places > 1 ? 'places à prendre' : 'place à prendre'} />
            </>
          )
        }
      />

      <BandeauJours aujourdhui={aujourdhui} date={date} surChoix={setDate} libelle="Jour des matchs" />

      <div className="mt-8" aria-live="polite">
        {!date && <p className="text-sauge">Choisis une date.</p>}
        {date && courant === null && (
          <ul aria-label="Chargement des matchs" className="divide-y divide-sauge/15">
            {[0, 1].map((i) => (
              <li key={i} className="h-24 animate-pulse bg-nuit-claire/60 motion-reduce:animate-none" />
            ))}
          </ul>
        )}
        {courant && matchs === null && <Alerte>Impossible de charger les matchs. Réessaie dans un instant.</Alerte>}
        {matchs?.length === 0 && <p className="text-sauge">Aucun match ne cherche de joueurs ce jour-là.</p>}
      </div>

      {matchs && matchs.length > 0 && (
        <ul className="divide-y divide-sauge/15 border-y border-sauge/15">
          {matchs.map((m) => {
            const demande = demandes[m.id]
            return (
              <li
                key={m.id}
                className="grid grid-cols-[auto_1fr] items-center gap-x-6 gap-y-4 py-6 sm:grid-cols-[6rem_1fr_auto] sm:px-4"
              >
                <span className="font-titre text-4xl leading-none font-extrabold text-papier tabular-nums">
                  {formatHeure(m.startsAt)}
                </span>
                <span className="flex flex-col gap-2">
                  <span className="font-titre text-xl font-extrabold tracking-wide text-papier uppercase">
                    {noms.get(m.venueId) ?? 'Terrain'}
                  </span>
                  <span className="flex items-center gap-3">
                    <span aria-hidden="true" className="flex gap-1">
                      {Array.from({ length: Math.min(m.openSpots, 10) }, (_, i) => (
                        <span key={i} className="size-2.5 border border-citron bg-citron/30" />
                      ))}
                    </span>
                    <span className="text-sm text-citron">
                      {m.openSpots === 1 ? '1 place ouverte' : `${m.openSpots} places ouvertes`}
                    </span>
                  </span>
                </span>
                <span className="col-span-2 flex flex-col items-start gap-2 sm:col-span-1 sm:items-end">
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
