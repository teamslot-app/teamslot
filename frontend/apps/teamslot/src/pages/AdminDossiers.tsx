import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { listerDossiers, type Echec, type ResumeDossier } from '../admin/donnees'
import { formatHeure, formatJour } from '../format'
import Alerte from '@teamslot/ui/ui/Alerte'
import EnTetePage, { Chiffre } from '@teamslot/ui/ui/EnTetePage'

const numero = (i: number) => String(i + 1).padStart(2, '0')

/**
 * SCRUM-162 : dossiers de terrain en attente, pour l'administrateur (routes de SCRUM-137). Même style « tableau
 * d'affichage » que la liste des terrains : un dossier par rangée, numéroté, du plus ancien envoi au plus récent.
 * Aucune donnée personnelle : l'API ne donne que l'identifiant du propriétaire, qui n'est pas affiché.
 */
export default function AdminDossiers() {
  // undefined : chargement
  const [etat, setEtat] = useState<{ dossiers: ResumeDossier[] } | { echec: Echec } | undefined>(undefined)
  const [essai, setEssai] = useState(0)

  useEffect(() => {
    let annule = false // la page quittée avant la réponse ne doit plus rien afficher
    listerDossiers().then((r) => {
      if (!annule) setEtat(r.ok ? { dossiers: r.valeur } : { echec: r.echec })
    })
    return () => {
      annule = true
    }
  }, [essai])

  function reessayer() {
    setEtat(undefined)
    setEssai((n) => n + 1)
  }

  const dossiers = etat && 'dossiers' in etat ? etat.dossiers : null

  return (
    <main className="mx-auto max-w-6xl px-5 py-12 sm:px-8 sm:py-16">
      <EnTetePage
        surtitre="Administration"
        titre="Dossiers"
        accroche="Les terrains qui attendent ta décision, du plus ancien envoi au plus récent."
        chiffres={
          dossiers && (
            <Chiffre valeur={String(dossiers.length)} legende={dossiers.length > 1 ? 'dossiers en attente' : 'dossier en attente'} />
          )
        }
      />

      <div aria-live="polite">
        {etat === undefined && (
          <ul aria-label="Chargement des dossiers" className="divide-y divide-sauge/15">
            {[0, 1, 2].map((i) => (
              <li key={i} className="flex animate-pulse items-center gap-6 py-8 motion-reduce:animate-none">
                <span className="h-10 w-12 bg-nuit-claire" />
                <span className="h-6 flex-1 bg-nuit-claire" />
                <span className="h-6 w-28 bg-nuit-claire" />
              </li>
            ))}
          </ul>
        )}
        {etat && 'echec' in etat && etat.echec === 'interdit' && (
          <div className="mt-10">
            <Alerte>Cette page est réservée aux administrateurs.</Alerte>
          </div>
        )}
        {etat && 'echec' in etat && etat.echec !== 'interdit' && (
          <div className="mt-10 flex flex-col items-start gap-4">
            <Alerte>Impossible de charger les dossiers. Vérifie ta connexion.</Alerte>
            <button type="button" onClick={reessayer} className="lien-secondaire">
              Réessayer
            </button>
          </div>
        )}
        {dossiers?.length === 0 && <p className="mt-10 text-sauge">Aucun dossier en attente. Tout est à jour.</p>}
      </div>

      {dossiers && dossiers.length > 0 && (
        <ol className="divide-y divide-sauge/15 border-b border-sauge/15">
          {dossiers.map((dossier, i) => (
            <li key={dossier.id}>
              <Link
                to={`/admin/dossiers/${dossier.id}`}
                className="group relative grid grid-cols-[auto_1fr] items-start gap-x-5 gap-y-4 px-3 py-8 transition-colors duration-200 hover:bg-nuit-claire sm:grid-cols-[5rem_1fr_auto] sm:gap-x-8 sm:px-4"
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
                    {dossier.name}
                  </span>
                  <span className="text-sm">{dossier.address}</span>
                  <span className="text-xs tracking-widest text-sauge uppercase">
                    Envoyé le {formatJour(dossier.submittedAt)} à {formatHeure(dossier.submittedAt)}
                  </span>
                </span>

                <span className="col-span-2 flex items-center sm:col-span-1 sm:justify-end">
                  <span className="inline-flex items-center gap-2 text-sm font-semibold text-papier group-hover:text-citron">
                    Examiner le dossier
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
