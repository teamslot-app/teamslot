import { useId, type ReactNode } from 'react'
import Alerte from '@teamslot/ui/ui/Alerte'
import { CLASSE_SAISIE } from '@teamslot/ui/ui/Champ'
import EnTetePage from '@teamslot/ui/ui/EnTetePage'
import type { DossierValide } from './appels'
import { aujourdhuiAuMaroc, joursSuivants, jourLisible } from './heure'
import { useMonTerrain } from './useMonTerrain'

type Props = {
  surtitre: string
  titre: string
  accroche: ReactNode
  /** Chiffres clés de l'en-tête, affichés quand le terrain est connu (facultatif). */
  chiffres?: (dossier: DossierValide) => ReactNode
  children: (venueId: string, dossier: DossierValide) => ReactNode
}

/**
 * Page de l'espace gérant, style « tableau d'affichage » (comme la plateforme joueur) : en-tête commun, puis le
 * contenu seulement quand le terrain du gérant est connu.
 */
export function Cadre({ surtitre, titre, accroche, chiffres, children }: Props) {
  const terrain = useMonTerrain()
  return (
    <main className="mx-auto max-w-6xl px-5 py-12 sm:px-8 sm:py-16">
      <EnTetePage
        surtitre={surtitre}
        titre={titre}
        accroche={accroche}
        chiffres={terrain.etat === 'pret' && chiffres ? chiffres(terrain.dossier) : undefined}
      />
      <div className="mt-10">
        {terrain.etat === 'chargement' && <p className="text-sauge">Chargement…</p>}
        {terrain.etat === 'erreur' && <Alerte>{terrain.message}</Alerte>}
        {terrain.etat === 'sans-terrain' && (
          <p className="max-w-lg text-sauge">
            Aucun terrain validé n’est rattaché à ton compte pour l’instant. Si ton dossier vient d’être validé,
            déconnecte-toi puis reconnecte-toi.
          </p>
        )}
        {terrain.etat === 'pret' && children(terrain.venueId, terrain.dossier)}
      </div>
    </main>
  )
}

/**
 * Choix du jour (journée du Maroc, comme le lit le serveur), style « tableau d'affichage » : les 7 prochains jours
 * en un clic (aria-pressed sur le jour choisi), et le champ Jour pour n'importe quelle autre date.
 */
export function ChoixJour({
  jour,
  onChange,
  libelle,
}: {
  jour: string
  onChange: (jour: string) => void
  /** Titre de la zone, lu par les lecteurs d'écran. */
  libelle: string
}) {
  const id = useId()
  return (
    <section aria-label={libelle} className="flex flex-col gap-6 lg:flex-row lg:items-end lg:justify-between">
      <div className="flex gap-1 overflow-x-auto pb-1">
        {joursSuivants(aujourdhuiAuMaroc(), 7).map((j) => {
          const actif = j.date === jour
          return (
            <button
              key={j.date}
              type="button"
              aria-pressed={actif}
              aria-label={jourLisible(j.date)}
              onClick={() => onChange(j.date)}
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
      <div className="flex flex-col gap-1.5">
        <label htmlFor={id} className="text-sm font-semibold text-papier">
          Jour
        </label>
        <input
          id={id}
          type="date"
          value={jour}
          required
          onChange={(e) => e.target.value && onChange(e.target.value)}
          className={`${CLASSE_SAISIE} w-56 border-sauge/35 hover:border-sauge/60`}
        />
      </div>
    </section>
  )
}
