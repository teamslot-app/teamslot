// Copie de apps/teamslot/src/ui/EnTetePage.tsx (refonte du gérant). Garder les deux identiques.
import type { ReactNode } from 'react'
import { useCompteur } from './compteur'

type Props = {
  /** Petite ligne au-dessus du titre (étape du parcours, rubrique). */
  surtitre: string
  titre: string
  /** Phrase sous le titre. */
  accroche: ReactNode
  /** Chiffres clés affichés sous l'accroche (facultatif). */
  chiffres?: ReactNode
}

/**
 * Copie de apps/teamslot/src/ui/EnTetePage.tsx (refonte du gérant). Garder les deux identiques.
 *
 *
 * En-tête commun des pages connectées, style « tableau d'affichage » : surtitre précédé d'un trait de craie,
 * grand titre en capitales, accroche, puis une ligne de chiffres clés.
 */
export default function EnTetePage({ surtitre, titre, accroche, chiffres }: Props) {
  return (
    <header className="border-b border-sauge/15 pb-10">
      <p className="flex items-center gap-3 text-sm font-semibold tracking-[0.2em] text-citron uppercase">
        <span aria-hidden="true" className="h-0.5 w-8 bg-citron" />
        {surtitre}
      </p>
      <h1 className="mt-5 text-5xl font-extrabold tracking-tight text-papier uppercase sm:text-7xl">{titre}</h1>
      <p className="mt-4 max-w-xl text-lg text-sauge">{accroche}</p>
      {chiffres && <div className="mt-8 flex flex-wrap gap-x-10 gap-y-4">{chiffres}</div>}
    </header>
  )
}

/**
 * Un chiffre clé : valeur en grand, légende en petit dessous. Les nombres défilent jusqu'à leur valeur à l'arrivée
 * sur la page (tableau de score) ; pendant le défilement, les lecteurs d'écran lisent directement la valeur finale.
 */
export function Chiffre({ valeur, legende }: { valeur: string; legende: string }) {
  const defilement = useCompteur(valeur)
  return (
    <p className="flex flex-col">
      <span className="font-titre text-3xl font-extrabold text-papier tabular-nums">
        {defilement === null ? (
          valeur
        ) : (
          <>
            <span aria-hidden="true">{defilement}</span>
            <span className="sr-only">{valeur}</span>
          </>
        )}
      </span>
      <span className="text-xs tracking-widest text-sauge uppercase">{legende}</span>
    </p>
  )
}
