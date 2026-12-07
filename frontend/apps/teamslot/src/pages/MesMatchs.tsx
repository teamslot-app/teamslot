import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { api } from '../api'
import { formatHeure, formatJour } from '../format'
import { STATUTS, useNomsTerrains, type Match } from '../matchs/commun'
import Alerte from '../ui/Alerte'

/**
 * SCRUM-77, repris de apps/web (SCRUM-154) : mes matchs à venir, comme organisateur ou participant avec compte ;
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

  return (
    <main className="mx-auto max-w-6xl px-5 py-12 sm:px-8">
      <h1 className="text-4xl font-extrabold tracking-tight text-papier">Mes matchs</h1>
      <p className="mt-3 max-w-md text-sauge">Les matchs à venir que tu organises ou où tu es inscrit.</p>

      <div className="mt-10" aria-live="polite">
        {matchs === undefined && <p className="text-sauge">Chargement…</p>}
        {matchs === null && (
          <div className="flex flex-col items-start gap-4">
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
          <p className="text-sauge">
            Aucun match à venir.{' '}
            <Link to="/terrains" className="lien-secondaire">
              Réserver un terrain
            </Link>
          </p>
        )}
      </div>

      {matchs && matchs.length > 0 && (
        <ul className="divide-y divide-sauge/15 border-y border-sauge/15">
          {matchs.map((m) => (
            <li key={m.id}>
              <Link
                to={`/matchs/${m.id}`}
                className="group flex min-h-16 flex-wrap items-center justify-between gap-x-6 gap-y-1 py-4"
              >
                <span className="text-lg font-bold text-papier group-hover:text-citron">
                  {m.startsAt ? `${formatJour(m.startsAt)} à ${formatHeure(m.startsAt)}` : 'Match'}
                </span>
                <span className="text-sm text-sauge">
                  {(m.venueId && noms.get(m.venueId)) ?? 'Terrain'} · {STATUTS[m.status] ?? m.status}
                </span>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </main>
  )
}
