import { useEffect, useRef, useState } from 'react'

const ETAPES = ['Tracer le terrain', 'Allumer les projecteurs', 'Coup d’envoi']

/**
 * Écran d'ouverture (idée de la « séquence de démarrage » du template Ordin, réécrite pour TeamSlot).
 * Le pourcentage suit le VRAI chargement de la sphère : 1 = code three.js reçu, 2 = canevas créé,
 * 3 = première image dessinée. Jamais plus de 3 s : passé ce délai, il s'efface quoi qu'il arrive.
 * Décoratif (aria-hidden) et sans clic (pointer-events: none) : la page est déjà là en dessous.
 */
export default function CoupDEnvoi({ etape }: { etape: number }) {
  const [affiche, setAffiche] = useState(0)
  const [fini, setFini] = useState(false)
  const [parti, setParti] = useState(false)
  const cible = useRef(0)
  const barre = useRef<HTMLSpanElement>(null)

  useEffect(() => {
    cible.current = Math.max(cible.current, (etape / ETAPES.length) * 100)
  }, [etape])

  // longueur de la barre par variable CSS (pas d'attribut style : CSP)
  useEffect(() => {
    barre.current?.style.setProperty('--niveau', String(affiche / 100))
  }, [affiche])

  // le chiffre rattrape la vraie progression, en douceur
  useEffect(() => {
    let image = 0
    function avancer() {
      setAffiche((a) => {
        const suivant = a + Math.max(1, (cible.current - a) * 0.18)
        return Math.min(cible.current, Math.round(suivant))
      })
      image = requestAnimationFrame(avancer)
    }
    image = requestAnimationFrame(avancer)
    const secours = window.setTimeout(() => setFini(true), 3000)
    return () => {
      cancelAnimationFrame(image)
      window.clearTimeout(secours)
    }
  }, [])

  useEffect(() => {
    if (affiche < 100) return
    const t = window.setTimeout(() => setFini(true), 250)
    return () => window.clearTimeout(t)
  }, [affiche])

  useEffect(() => {
    if (!fini) return
    const t = window.setTimeout(() => setParti(true), 900)
    return () => window.clearTimeout(t)
  }, [fini])

  if (parti) return null
  return (
    <div aria-hidden="true" className={`coup-d-envoi ${fini ? 'termine' : ''}`}>
      <div className="coup-d-envoi-panneau">
        <p className="coup-d-envoi-titre">TeamSlot · avant-match</p>
        <ol>
          {ETAPES.map((nom, i) => (
            <li key={nom} className={etape > i ? 'fait' : ''}>
              <span>{String(i + 1).padStart(2, '0')}</span>
              {nom}
            </li>
          ))}
        </ol>
        <p className="coup-d-envoi-pourcentage">
          {affiche}
          <small>%</small>
        </p>
        <span ref={barre} className="coup-d-envoi-barre" />
      </div>
    </div>
  )
}
