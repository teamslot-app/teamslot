import { useSyncExternalStore } from 'react'
import { session } from './session'

/**
 * SCRUM-162 : le rôle porté par le jeton d'accès (claim « role », SCRUM-137 : ADMIN pour une adresse vérifiée de
 * TEAMSLOT_ADMIN_EMAILS). Sert seulement à l'AFFICHAGE (montrer ou non le lien « Administration ») : la signature
 * n'est pas vérifiée ici, et c'est le serveur qui décide de chaque accès (403 sinon).
 */
export function roleDuJeton(jeton: string | null): string | null {
  if (!jeton) return null
  const morceaux = jeton.split('.')
  if (morceaux.length !== 3) return null
  try {
    const base64 = morceaux[1].replace(/-/g, '+').replace(/_/g, '/')
    const complet = base64.padEnd(base64.length + ((4 - (base64.length % 4)) % 4), '=')
    const charge = JSON.parse(atob(complet)) as { role?: unknown }
    return typeof charge.role === 'string' ? charge.role : null
  } catch {
    return null
  }
}

export const estAdmin = (): boolean => roleDuJeton(session.accessToken()) === 'ADMIN'

/** Relu à chaque changement de session (connexion, rafraîchissement du jeton, déconnexion). */
export function useEstAdmin(): boolean {
  return useSyncExternalStore(session.abonner, estAdmin)
}
