import { useEffect, useRef, useState } from 'react'

/** Ajoute la classe « visible » quand l'élément entre à l'écran (une seule fois). */
export function useVisible<T extends HTMLElement>() {
  const ref = useRef<T>(null)
  const [visible, setVisible] = useState(() => typeof IntersectionObserver === 'undefined')
  useEffect(() => {
    const el = ref.current
    if (!el || typeof IntersectionObserver === 'undefined') return
    const obs = new IntersectionObserver(
      ([entree]) => {
        if (entree.isIntersecting) {
          setVisible(true)
          obs.disconnect()
        }
      },
      { threshold: 0.35 },
    )
    obs.observe(el)
    return () => obs.disconnect()
  }, [])
  return { ref, visible }
}

/** Le bandeau ralentit quand la souris passe dessus (comme le « logo cloud ») : on agit sur l'animation CSS. */
export function useRalentiAuSurvol<T extends HTMLElement>(ralenti = 0.3) {
  const ref = useRef<T>(null)
  useEffect(() => {
    const el = ref.current
    if (!el || typeof el.getAnimations !== 'function') return
    const vitesse = (v: number) => () => {
      for (const a of el.getAnimations({ subtree: true })) a.updatePlaybackRate(v)
    }
    const lent = vitesse(ralenti)
    const normal = vitesse(1)
    el.addEventListener('pointerenter', lent)
    el.addEventListener('pointerleave', normal)
    return () => {
      el.removeEventListener('pointerenter', lent)
      el.removeEventListener('pointerleave', normal)
    }
  }, [ralenti])
  return ref
}
