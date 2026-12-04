import { useEffect, useState } from 'react'
import { Link, Navigate, useParams } from 'react-router-dom'
import { dateDuJour, formatHeure, formatMontant } from '../format'
import { listerCreneaux, trouverTerrain, type Creneau, type Terrain } from '../terrains/donnees'
import Alerte from '../ui/Alerte'

type Resultat = { cle: string; creneaux: Creneau[] | null }

const cleDe = (terrainId: string, date: string) => `${terrainId}|${date}`

/** SCRUM-153 : créneaux d'un terrain pour une date (reprise de apps/web, habillage « Terrain de nuit »). */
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

  return (
    <main className="mx-auto max-w-6xl px-5 py-12 sm:px-8">
      <p>
        <Link to="/terrains" className="lien-secondaire">
          ← Terrains
        </Link>
      </p>
      <h1 className="mt-4 text-4xl font-extrabold tracking-tight text-papier">
        {terrain ? terrain.name : 'Créneaux'}
      </h1>

      <label className="mt-8 flex max-w-xs flex-col gap-2 font-semibold text-papier">
        Date
        <input
          type="date"
          value={date}
          min={aujourdhui}
          onChange={(e) => setDate(e.target.value)}
          className="min-h-12 rounded-md border border-sauge/30 bg-nuit-claire px-4 text-papier"
        />
      </label>

      <div className="mt-8" aria-live="polite">
        {!date && <p className="text-sauge">Choisis une date.</p>}
        {date && !enErreur && (terrain === undefined || courant === null) && <p className="text-sauge">Chargement…</p>}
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
        <ul className="divide-y divide-sauge/15 border-y border-sauge/15">
          {creneaux.map((creneau) => (
            <li key={creneau.id} className="flex min-h-16 items-center justify-between gap-6 py-3">
              <span className="font-bold text-papier">
                {formatHeure(creneau.start)} – {formatHeure(creneau.end)}
                {creneau.price && (
                  <span className="ml-3 font-normal text-sauge">{formatMontant(creneau.price)}</span>
                )}
              </span>
              {creneau.available ? (
                <Link
                  to={`/terrains/${terrainId}/creneaux/${creneau.id}`}
                  state={{ start: creneau.start, end: creneau.end }}
                  className="lien-secondaire"
                >
                  Réserver
                </Link>
              ) : (
                <span className="text-sm text-sauge">Indisponible</span>
              )}
            </li>
          ))}
        </ul>
      )}
    </main>
  )
}
