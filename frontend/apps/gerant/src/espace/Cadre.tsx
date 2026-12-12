import { useId, type ReactNode } from 'react'
import Alerte from '../ui/Alerte'
import { CLASSE_SAISIE } from '../ui/Champ'
import type { DossierValide } from './appels'
import { useMonTerrain } from './useMonTerrain'

/** Page de l'espace gérant : titre, puis le contenu seulement quand le terrain du gérant est connu. */
export function Cadre({
  titre,
  children,
}: {
  titre: string
  children: (venueId: string, dossier: DossierValide) => ReactNode
}) {
  const terrain = useMonTerrain()
  return (
    <main className="mx-auto max-w-4xl px-5 py-12 sm:px-8">
      <h1 className="text-4xl font-extrabold tracking-tight text-papier">{titre}</h1>
      <div className="mt-8">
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

/** Choix du jour (journée du Maroc, comme le lit le serveur). */
export function ChoixJour({ jour, onChange }: { jour: string; onChange: (jour: string) => void }) {
  const id = useId()
  return (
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
  )
}
