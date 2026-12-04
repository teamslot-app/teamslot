import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { formatMontant } from '../format'
import { listerTerrains, type Terrain } from '../terrains/donnees'
import Alerte from '../ui/Alerte'

/** SCRUM-153 : terrains publiés (reprise de apps/web, habillage « Terrain de nuit »). */
export default function Terrains() {
  // undefined : chargement ; null : erreur
  const [terrains, setTerrains] = useState<Terrain[] | null | undefined>(undefined)
  const [essai, setEssai] = useState(0)

  useEffect(() => {
    let annule = false // la page quittée avant la réponse ne doit plus rien afficher
    listerTerrains().then((liste) => {
      if (!annule) setTerrains(liste)
    })
    return () => {
      annule = true
    }
  }, [essai])

  function reessayer() {
    setTerrains(undefined)
    setEssai((n) => n + 1)
  }

  return (
    <main className="mx-auto max-w-6xl px-5 py-12 sm:px-8">
      <h1 className="text-4xl font-extrabold tracking-tight text-papier">Terrains</h1>
      <p className="mt-3 max-w-md text-sauge">Choisis un terrain pour voir ses créneaux libres.</p>

      <div className="mt-10" aria-live="polite">
        {terrains === undefined && <p className="text-sauge">Chargement…</p>}
        {terrains === null && (
          <div className="flex flex-col items-start gap-4">
            <Alerte>Impossible de charger les terrains. Vérifie ta connexion.</Alerte>
            <button type="button" onClick={reessayer} className="lien-secondaire">
              Réessayer
            </button>
          </div>
        )}
        {terrains?.length === 0 && <p className="text-sauge">Aucun terrain publié pour le moment.</p>}
      </div>

      {terrains && terrains.length > 0 && (
        <ul className="divide-y divide-sauge/15 border-y border-sauge/15">
          {terrains.map((terrain) => (
            <li key={terrain.id}>
              <Link
                to={`/terrains/${terrain.id}`}
                className="group flex min-h-16 items-center justify-between gap-6 py-4 hover:text-citron"
              >
                <span className="text-lg font-bold text-papier group-hover:text-citron">{terrain.name}</span>
                <span className="text-sm text-sauge">
                  {formatMontant(terrain.prixHeure)} / heure
                  {terrain.acceptsOnSitePayment && <> · paiement sur place possible</>}
                </span>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </main>
  )
}
