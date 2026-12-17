import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { api } from '@teamslot/ui/api'
import { formatHeure, formatJour } from '../format'

const FUSEAU = 'Africa/Casablanca'
/** Morceaux de date à Marrakech, pour le bloc « calendrier » d'une rangée : jour de la semaine, numéro, mois. */
const morceau = (iso: string, o: Intl.DateTimeFormatOptions) =>
  new Intl.DateTimeFormat('fr-FR', { ...o, timeZone: FUSEAU }).format(new Date(iso))

import { STATUTS, useNomsTerrains, type Match } from '../matchs/commun'
import Alerte from '@teamslot/ui/ui/Alerte'
import EnTetePage, { Chiffre } from '@teamslot/ui/ui/EnTetePage'

/**
 * SCRUM-77, repris de apps/web (SCRUM-154), style « tableau d'affichage » : mes matchs à venir, comme organisateur ou participant avec compte ;
 * les matchs annulés restent affichés. Aucun identifiant envoyé : le serveur lit l'identité dans le jeton.
 */
export default function MesMatchs() {
  // undefined : chargement ; null : erreur
  const [matchs, setMatchs] = useState<Match[] | null | undefined>(undefined)
  const [essai, setEssai] = useState(0)
  const noms = useNomsTerrains()

  useEffect(() => {
    let annule = false // la page quittée avant la réponse ne doit plus rien afficher
    api.match
      .GET('/api/v1/matches')
      .then(({ data }) => {
        if (!annule) setMatchs(data ?? null)
      })
      .catch(() => {
        if (!annule) setMatchs(null)
      })
    return () => {
      annule = true
    }
  }, [essai])

  const actifs = matchs?.filter((m) => m.status !== 'CANCELLED') ?? []
  const aRegler = actifs.filter((m) => m.status === 'PENDING_PAYMENT').length

  return (
    <main className="mx-auto max-w-6xl px-5 py-12 sm:px-8 sm:py-16">
      <EnTetePage
        surtitre="Ton calendrier"
        titre="Mes matchs"
        accroche="Les matchs à venir que tu organises ou où tu es inscrit."
        chiffres={
          matchs &&
          matchs.length > 0 && (
            <>
              <Chiffre valeur={String(actifs.length)} legende={actifs.length > 1 ? 'matchs à venir' : 'match à venir'} />
              <Chiffre valeur={String(aRegler)} legende="en attente de paiement" />
            </>
          )
        }
      />

      <div aria-live="polite">
        {matchs === undefined && (
          <ul aria-label="Chargement des matchs" className="divide-y divide-sauge/15">
            {[0, 1, 2].map((i) => (
              <li key={i} className="flex animate-pulse items-center gap-6 py-8 motion-reduce:animate-none">
                <span className="h-16 w-16 bg-nuit-claire" />
                <span className="h-6 flex-1 bg-nuit-claire" />
              </li>
            ))}
          </ul>
        )}
        {matchs === null && (
          <div className="mt-10 flex flex-col items-start gap-4">
            <Alerte>Impossible de charger tes matchs. Réessaie dans un instant.</Alerte>
            <button
              type="button"
              onClick={() => {
                setMatchs(undefined)
                setEssai((n) => n + 1)
              }}
              className="lien-secondaire"
            >
              Réessayer
            </button>
          </div>
        )}
        {matchs?.length === 0 && (
          <div className="mt-12 flex flex-col items-start gap-6">
            <p className="font-titre text-3xl font-extrabold text-papier">Aucun match à venir.</p>
            <p className="max-w-md text-sauge">Choisis un terrain et une heure : ton match apparaîtra ici.</p>
            <Link to="/terrains" className="bouton-principal">
              Réserver un terrain
            </Link>
          </div>
        )}
      </div>

      {matchs && matchs.length > 0 && (
        <ol className="divide-y divide-sauge/15 border-b border-sauge/15">
          {matchs.map((m) => {
            const annule = m.status === 'CANCELLED'
            return (
              <li key={m.id}>
                <Link
                  to={`/matchs/${m.id}`}
                  className={`group relative grid grid-cols-[4.5rem_1fr] items-center gap-x-5 gap-y-2 py-6 transition-colors duration-200 hover:bg-nuit-claire px-3 sm:grid-cols-[5rem_1fr_auto] sm:gap-x-8 sm:px-4 ${annule ? 'opacity-60' : ''}`}
                >
                  <span
                    aria-hidden="true"
                    className="absolute inset-y-0 left-0 w-0 bg-citron transition-[width] duration-200 group-hover:w-1 group-focus-visible:w-1"
                  />
                  {m.startsAt ? (
                    <span aria-hidden="true" className="flex flex-col items-center border border-sauge/20 py-2">
                      <span className="text-xs tracking-widest text-sauge uppercase">{morceau(m.startsAt, { weekday: 'short' })}</span>
                      <span className="font-titre text-3xl leading-none font-extrabold text-papier tabular-nums group-hover:text-citron">
                        {morceau(m.startsAt, { day: 'numeric' })}
                      </span>
                      <span className="text-xs tracking-widest text-sauge uppercase">{morceau(m.startsAt, { month: 'short' })}</span>
                    </span>
                  ) : (
                    <span aria-hidden="true" />
                  )}
                  <span className="flex min-w-0 flex-col gap-1">
                    <span className={`font-titre text-xl font-extrabold text-papier sm:text-2xl ${annule ? 'line-through' : ''}`}>
                      {m.startsAt ? `${formatJour(m.startsAt)} à ${formatHeure(m.startsAt)}` : 'Match'}
                    </span>
                    <span className="text-sm text-sauge">
                      {(m.venueId && noms.get(m.venueId)) ?? 'Terrain'} · {STATUTS[m.status] ?? m.status}
                    </span>
                  </span>
                  <span className="col-span-2 inline-flex items-center gap-2 text-sm font-semibold text-papier group-hover:text-citron sm:col-span-1">
                    Voir le match
                    <svg
                      aria-hidden="true"
                      viewBox="0 0 20 20"
                      className="size-4 fill-none stroke-current transition-transform duration-200 group-hover:translate-x-1 motion-reduce:transition-none"
                      strokeWidth="2"
                    >
                      <path d="M4 10h12m-5-5 5 5-5 5" strokeLinecap="round" strokeLinejoin="round" />
                    </svg>
                  </span>
                </Link>
              </li>
            )
          })}
        </ol>
      )}
    </main>
  )
}
