import { useEffect, useRef, useState } from 'react'

// Copie de apps/teamslot/src/ui/compteur.ts (refonte du gérant). Garder les deux identiques.

/** Durée du défilement d'un chiffre, en millisecondes. */
const DUREE = 900

/**
 * Sépare une valeur affichée en un nombre entier à faire défiler et un suffixe fixe :
 * « 3 » → 3 + «  », « 100 MAD » → 100 + « MAD », « 3/10 » → 3 + « /10 ».
 * Les autres valeurs (« 18:00 », « 150,50 MAD », « Oui ») ne défilent pas : null.
 */
export function decouper(valeur: string): { nombre: number; suffixe: string } | null {
  const m = /^(\d{1,6})(\s[A-Z]{3}|\/\d+)?$/.exec(valeur)
  return m ? { nombre: Number(m[1]), suffixe: m[2] ?? '' } : null
}

/** Animations permises : le navigateur sait le dire, et la personne n'a pas demandé à les réduire. */
export function animationsPermises(): boolean {
  return typeof window !== 'undefined' && typeof window.matchMedia === 'function'
    ? !window.matchMedia('(prefers-reduced-motion: reduce)').matches
    : false
}

/**
 * Fait défiler un chiffre clé jusqu'à sa valeur, comme un tableau de score (ralenti à la fin).
 * Renvoie le texte à afficher pendant le défilement, ou null quand il n'y a rien à animer (valeur finale affichée).
 * Si la valeur change (autre date choisie), le chiffre repart de l'ancienne valeur vers la nouvelle.
 */
export function useCompteur(valeur: string): string | null {
  const [courant, setCourant] = useState<{ valeur: string; texte: string } | null>(() => {
    const m = decouper(valeur)
    return m && animationsPermises() ? { valeur, texte: `0${m.suffixe}` } : null
  })
  const precedent = useRef(0)

  useEffect(() => {
    const m = decouper(valeur)
    if (!m || !animationsPermises()) return
    const depart = precedent.current
    const fin = m.nombre
    precedent.current = fin
    if (depart === fin) return
    let image = 0
    // Départ = horodatage de la PREMIÈRE image (et pas performance.now()) : l'horodatage que le navigateur donne à
    // requestAnimationFrame peut être un peu antérieur à l'appel ; k serait négatif et le chiffre deviendrait
    // négatif (vu dans un test sur une machine plus lente). k est aussi borné entre 0 et 1.
    let t0: number | null = null
    const pas = (t: number) => {
      t0 ??= t
      const k = Math.min(1, Math.max(0, (t - t0) / DUREE))
      const n = Math.round(depart + (fin - depart) * (1 - (1 - k) ** 3))
      if (k < 1) {
        setCourant({ valeur, texte: `${n}${m.suffixe}` })
        image = requestAnimationFrame(pas)
      } else setCourant(null)
    }
    image = requestAnimationFrame(pas)
    return () => cancelAnimationFrame(image)
  }, [valeur])

  return courant && courant.valeur === valeur ? courant.texte : null
}
