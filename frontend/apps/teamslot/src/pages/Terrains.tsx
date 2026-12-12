import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { formatMontant } from '../format'
import { listerTerrains, type Montant, type Terrain } from '../terrains/donnees'
import Alerte from '../ui/Alerte'
import EnTetePage, { Chiffre } from '../ui/EnTetePage'

/** Montant sans la devise, pour l'afficher en grand : 12000 -> « 120 », 12050 -> « 120,50 ». */
const chiffreMontant = ({ amount }: Montant) =>
  new Intl.NumberFormat('fr-MA', { minimumFractionDigits: amount % 100 === 0 ? 0 : 2 }).format(amount / 100)

const numero = (i: number) => String(i + 1).padStart(2, '0')

/**
 * SCRUM-153 : terrains publiés. Style « tableau d'affichage » : un terrain par rangée, numéroté, prix en grand,
 * équipements et règle d'annulation visibles avant de cliquer. Toute la rangée mène aux créneaux.
 */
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

  const prixMin =
    terrains && terrains.length > 0
      ? terrains.reduce((min, t) => (t.prixHeure.amount < min.amount ? t.prixHeure : min), terrains[0].prixHeure)
      : null

  return (
    <main className="mx-auto max-w-6xl px-5 py-12 sm:px-8 sm:py-16">
      <EnTetePage
        surtitre="Étape 1 · Choisis ton terrain"
        titre="Terrains"
        accroche="Choisis un terrain pour voir ses créneaux libres."
        chiffres={
          terrains &&
          terrains.length > 0 &&
          prixMin && (
            <>
              <Chiffre valeur={String(terrains.length)} legende={terrains.length > 1 ? 'terrains' : 'terrain'} />
              <Chiffre valeur={`${chiffreMontant(prixMin)} ${prixMin.currency}`} legende="à partir de, par heure" />
              <Chiffre
                valeur={String(terrains.filter((t) => t.acceptsOnSitePayment).length)}
                legende="avec paiement sur place"
              />
            </>
          )
        }
      />

      <div aria-live="polite">
        {terrains === undefined && (
          <ul aria-label="Chargement des terrains" className="divide-y divide-sauge/15">
            {[0, 1, 2].map((i) => (
              <li key={i} className="flex animate-pulse items-center gap-6 py-8 motion-reduce:animate-none">
                <span className="h-10 w-12 bg-nuit-claire" />
                <span className="h-6 flex-1 bg-nuit-claire" />
                <span className="h-10 w-24 bg-nuit-claire" />
              </li>
            ))}
          </ul>
        )}
        {terrains === null && (
          <div className="mt-10 flex flex-col items-start gap-4">
            <Alerte>Impossible de charger les terrains. Vérifie ta connexion.</Alerte>
            <button type="button" onClick={reessayer} className="lien-secondaire">
              Réessayer
            </button>
          </div>
        )}
        {terrains?.length === 0 && <p className="mt-10 text-sauge">Aucun terrain publié pour le moment.</p>}
      </div>

      {terrains && terrains.length > 0 && (
        <ol className="divide-y divide-sauge/15 border-b border-sauge/15">
          {terrains.map((terrain, i) => (
            <li key={terrain.id}>
              <Link
                to={`/terrains/${terrain.id}`}
                className="group relative grid grid-cols-[auto_1fr] items-start gap-x-5 gap-y-4 py-8 transition-colors duration-200 hover:bg-nuit-claire sm:grid-cols-[5rem_1fr_auto] sm:gap-x-8 sm:px-4"
              >
                <span
                  aria-hidden="true"
                  className="absolute inset-y-0 left-0 w-0 bg-citron transition-[width] duration-200 group-hover:w-1 group-focus-visible:w-1"
                />
                <span
                  aria-hidden="true"
                  className="font-titre text-4xl leading-none font-extrabold text-sauge/40 tabular-nums transition-colors group-hover:text-citron sm:text-5xl"
                >
                  {numero(i)}
                </span>

                <span className="flex min-w-0 flex-col gap-3">
                  <span className="font-titre text-xl font-extrabold tracking-wide text-papier uppercase sm:text-2xl">
                    {terrain.name}
                  </span>
                  <span className="flex flex-wrap gap-x-5 gap-y-1 text-sm">
                    {terrain.acceptsOnSitePayment && (
                      <span className="inline-flex items-center gap-1.5 font-semibold text-citron">
                        <svg aria-hidden="true" viewBox="0 0 16 16" className="size-4 fill-none stroke-current" strokeWidth="2.5">
                          <path d="m3 8.5 3 3 7-7" strokeLinecap="round" strokeLinejoin="round" />
                        </svg>
                        Paiement sur place
                      </span>
                    )}
                    {terrain.annulationGratuiteHeures !== undefined && (
                      <span>Annulation gratuite jusqu’à {terrain.annulationGratuiteHeures} h avant</span>
                    )}
                  </span>
                  {terrain.equipment.length > 0 && (
                    <span className="text-sm text-sauge">
                      <span className="sr-only">Équipements : </span>
                      {terrain.equipment.map((e) => e.name).join(' · ')}
                    </span>
                  )}
                </span>

                <span className="col-span-2 flex items-end justify-between gap-6 sm:col-span-1 sm:flex-col sm:items-end sm:justify-start">
                  <span className="flex flex-col items-start sm:items-end">
                    <span aria-hidden="true" className="font-titre text-4xl leading-none font-extrabold text-papier tabular-nums sm:text-5xl">
                      {chiffreMontant(terrain.prixHeure)}
                    </span>
                    <span aria-hidden="true" className="mt-1 text-xs tracking-widest text-sauge uppercase">
                      {terrain.prixHeure.currency} / heure
                    </span>
                    <span className="sr-only">{formatMontant(terrain.prixHeure)} / heure</span>
                  </span>
                  <span className="inline-flex items-center gap-2 text-sm font-semibold text-papier group-hover:text-citron">
                    Voir les créneaux
                    <svg
                      aria-hidden="true"
                      viewBox="0 0 20 20"
                      className="size-4 fill-none stroke-current transition-transform duration-200 group-hover:translate-x-1 motion-reduce:transition-none"
                      strokeWidth="2"
                    >
                      <path d="M4 10h12m-5-5 5 5-5 5" strokeLinecap="round" strokeLinejoin="round" />
                    </svg>
                  </span>
                </span>
              </Link>
            </li>
          ))}
        </ol>
      )}
    </main>
  )
}
