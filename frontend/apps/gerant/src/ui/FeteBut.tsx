// Copie de apps/teamslot/src/ui/FeteBut.tsx (refonte du gérant). Garder les deux identiques.
import { useEffect, type AnimationEvent } from 'react'

/** Filet de sécurité : la fête se retire même si la fin d'animation n'arrive jamais (onglet caché, vieux navigateur). */
const DUREE_MAX = 2000

/**
 * « BUT ! » : petite fête de 1,6 s quand le match est réglé. Un ballon part du bas de l'écran et file dans un filet
 * qui se gonfle, l'écran s'éclaire en citron, puis « BUT ! » apparaît et s'efface.
 * Purement décorative : cachée aux lecteurs d'écran (le message de confirmation reste dans role="status"),
 * elle ne bloque aucun clic (pointer-events: none) et ne s'affiche pas si l'utilisateur réduit les animations
 * (décision prise par l'appelant, voir animationsPermises). Dessins en SVG, couleurs du thème : aucun fichier externe.
 */
export default function FeteBut({ surFin }: { surFin: () => void }) {
  useEffect(() => {
    const minuteur = setTimeout(surFin, DUREE_MAX)
    return () => clearTimeout(minuteur)
  }, [surFin])

  function fin(e: AnimationEvent<HTMLDivElement>) {
    // l'événement remonte aussi des enfants (ballon, filet, texte) : seule l'animation du cadre termine la fête
    if (e.target === e.currentTarget) surFin()
  }

  return (
    <div aria-hidden="true" data-fete="but" className="fete" onAnimationEnd={fin}>
      <div className="relative flex flex-col items-center">
        <svg viewBox="0 0 220 140" className="fete-filet h-36 w-56 fill-none stroke-craie/70" strokeWidth="2">
          <path d="M10 135V10h200v125" strokeWidth="5" className="stroke-papier" />
          {[30, 50, 70, 90, 110, 130, 150, 170, 190].map((x) => (
            <path key={`v${x}`} d={`M${x} 10v125`} strokeWidth="1" />
          ))}
          {[30, 50, 70, 90, 110].map((y) => (
            <path key={`h${y}`} d={`M10 ${y}h200`} strokeWidth="1" />
          ))}
        </svg>
        <svg viewBox="0 0 40 40" className="fete-ballon absolute top-16 size-14">
          <circle cx="20" cy="20" r="18" className="fill-papier stroke-encre" strokeWidth="1.5" />
          <path d="M20 12l7 5-3 8h-8l-3-8z" className="fill-encre" />
          <path d="M20 2v10M27 17l9-4M24 25l6 8M16 25l-6 8M13 17l-9-4" className="stroke-encre" strokeWidth="1.5" />
        </svg>
        <p className="fete-texte mt-6 font-titre text-8xl font-extrabold tracking-tight text-citron">BUT !</p>
      </div>
    </div>
  )
}
