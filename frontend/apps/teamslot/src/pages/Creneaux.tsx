import { useEffect, useState } from 'react'
import { Link, Navigate, useParams } from 'react-router-dom'
import { dateDuJour, formatChiffre, formatHeure, formatMontant, joursSuivants } from '../format'
import { listerCreneaux, trouverTerrain, type Creneau, type Terrain } from '../terrains/donnees'
import Alerte from '../ui/Alerte'
import EnTetePage, { Chiffre } from '../ui/EnTetePage'

type Resultat = { cle: string; creneaux: Creneau[] | null }

const cleDe = (terrainId: string, date: string) => `${terrainId}|${date}`

/**
 * SCRUM-153 : créneaux d'un terrain pour une date. Style « tableau d'affichage » : bandeau des 7 prochains jours
 * (le champ Date reste pour les dates plus lointaines), puis une grille d'heures ; un créneau libre est un lien
 * vers la réservation, un créneau pris est barré.
 */
export default function Creneaux() {
  const { venueId = '' } = useParams()
  // undefined : chargement ; null : erreur ; « inconnu » : terrain absent de la liste
  const [terrain, setTerrain] = useState<Terrain | 'inconnu' | null | undefined>(undefined)
  const [aujourdhui] = useState(dateDuJour)
  const [date, setDate] = useState(aujourdhui)
  const [resultat, setResultat] = useState<Resultat | null>(null)
  const [essai, setEssai] = useState(0)

  useEffect(() => {
    let annule = false
    trouverTerrain(venueId).then((t) => {
      if (!annule) setTerrain(t)
    })
    return () => {
      annule = true
    }
  }, [venueId, essai])

  const terrainId = terrain && terrain !== 'inconnu' ? terrain.id : null

  useEffect(() => {
    if (!terrainId || !date) return
    const cle = cleDe(terrainId, date)
    let annule = false // une réponse en retard ne doit pas écraser celle de la date choisie ensuite
    listerCreneaux(terrainId, date).then((creneaux) => {
      if (!annule) setResultat({ cle, creneaux })
    })
    return () => {
      annule = true
    }
  }, [terrainId, date, essai])

  if (terrain === 'inconnu') return <Navigate to="/terrains" replace />

  function reessayer() {
    if (terrain === null) setTerrain(undefined)
    setResultat(null)
    setEssai((n) => n + 1)
  }

  const courant = terrainId && resultat?.cle === cleDe(terrainId, date) ? resultat : null
  const creneaux = courant?.creneaux ?? null
  const enErreur = terrain === null || (courant !== null && creneaux === null)
  const libres = creneaux?.filter((c) => c.available).length ?? null
  const fiche = terrain ?? null

  return (
    <main className="mx-auto max-w-6xl px-5 py-12 sm:px-8 sm:py-16">
      <p className="mb-8">
        <Link to="/terrains" className="lien-secondaire">
          ← Terrains
        </Link>
      </p>
      <EnTetePage
        surtitre="Étape 2 · Choisis ton créneau"
        titre={fiche ? fiche.name : 'Créneaux'}
        accroche="Choisis un jour, puis une heure libre. Un match dure une heure."
        chiffres={
          fiche && (
            <>
              <Chiffre valeur={`${formatChiffre(fiche.prixHeure)} ${fiche.prixHeure.currency}`} legende="par heure" />
              {libres !== null && <Chiffre valeur={String(libres)} legende={libres > 1 ? 'créneaux libres ce jour' : 'créneau libre ce jour'} />}
              <Chiffre valeur={fiche.acceptsOnSitePayment ? 'Oui' : 'Non'} legende="paiement sur place" />
            </>
          )
        }
      />

      <section aria-label="Jour du match" className="mt-10 flex flex-col gap-6 lg:flex-row lg:items-end lg:justify-between">
        <div className="flex gap-1 overflow-x-auto pb-1">
          {joursSuivants(aujourdhui, 7).map((j) => {
            const actif = j.date === date
            return (
              <button
                key={j.date}
                type="button"
                aria-pressed={actif}
                onClick={() => setDate(j.date)}
                className={`flex min-h-16 min-w-16 flex-col items-center justify-center border-b-2 px-3 transition-colors ${
                  actif
                    ? 'border-citron bg-nuit-claire text-citron'
                    : 'border-sauge/15 text-sauge hover:border-sauge/40 hover:text-papier'
                }`}
              >
                <span className="text-xs tracking-widest uppercase">{j.jour}</span>
                <span className="font-titre text-2xl font-extrabold tabular-nums">{j.numero}</span>
              </button>
            )
          })}
        </div>
        <label className="flex max-w-xs flex-col gap-2 text-sm font-semibold text-papier">
          Date
          <input
            type="date"
            value={date}
            min={aujourdhui}
            onChange={(e) => setDate(e.target.value)}
            className="min-h-12 border border-sauge/30 bg-nuit-claire px-4 text-papier"
          />
        </label>
      </section>

      <div className="mt-8" aria-live="polite">
        {!date && <p className="text-sauge">Choisis une date.</p>}
        {date && !enErreur && (terrain === undefined || courant === null) && (
          <ul aria-label="Chargement des créneaux" className="grid grid-cols-2 gap-px sm:grid-cols-4 lg:grid-cols-6">
            {[0, 1, 2, 3, 4, 5].map((i) => (
              <li key={i} className="h-28 animate-pulse bg-nuit-claire motion-reduce:animate-none" />
            ))}
          </ul>
        )}
        {enErreur && (
          <div className="flex flex-col items-start gap-4">
            <Alerte>Impossible de charger les créneaux. Vérifie ta connexion.</Alerte>
            <button type="button" onClick={reessayer} className="lien-secondaire">
              Réessayer
            </button>
          </div>
        )}
        {creneaux?.length === 0 && <p className="text-sauge">Aucun créneau ce jour-là.</p>}
      </div>

      {terrainId && creneaux && creneaux.length > 0 && (
        <ul className="grid grid-cols-2 border-t border-l border-sauge/15 sm:grid-cols-4 lg:grid-cols-6">
          {creneaux.map((creneau) => {
            const heures = `${formatHeure(creneau.start)} – ${formatHeure(creneau.end)}`
            return (
              <li key={creneau.id} className="border-r border-b border-sauge/15">
                {creneau.available ? (
                  <Link
                    to={`/terrains/${terrainId}/creneaux/${creneau.id}`}
                    state={{ start: creneau.start, end: creneau.end }}
                    aria-label={`Réserver ${heures}`}
                    className="group flex h-full min-h-28 flex-col justify-between gap-3 p-4 transition-colors duration-200 hover:bg-citron hover:text-encre"
                  >
                    <span className="font-titre text-3xl font-extrabold text-papier tabular-nums group-hover:text-encre">
                      {formatHeure(creneau.start)}
                    </span>
                    <span className="flex flex-wrap items-end justify-between gap-x-2 text-sm">
                      <span className="text-sauge group-hover:text-encre">→ {formatHeure(creneau.end)}</span>
                      {creneau.price && (
                        <span className="font-semibold text-papier group-hover:text-encre">{formatMontant(creneau.price)}</span>
                      )}
                    </span>
                  </Link>
                ) : (
                  <div className="flex h-full min-h-28 flex-col justify-between gap-3 bg-nuit-claire/50 p-4">
                    <span className="font-titre text-3xl font-extrabold text-sauge/50 tabular-nums line-through">
                      {formatHeure(creneau.start)}
                    </span>
                    <span className="flex flex-col gap-0.5 text-sm text-sauge">
                      <span>
                        <span className="sr-only">{heures}, </span>
                        Indisponible
                      </span>
                      {creneau.price && <span className="text-xs">{formatMontant(creneau.price)}</span>}
                    </span>
                  </div>
                )}
              </li>
            )
          })}
        </ul>
      )}
    </main>
  )
}
