import { useSyncExternalStore } from 'react'

import { session } from './session'

/** Vrai quand un joueur est connecté ; l'écran se met à jour à la connexion et à la déconnexion. */
export function useEstConnecte(): boolean {
  return useSyncExternalStore(session.abonner, session.estConnecte)
}
