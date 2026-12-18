import { useSyncExternalStore } from 'react'
import { session } from '@teamslot/ui/auth/session'

import { roleDuJeton } from '@teamslot/ui/auth/role'
export { roleDuJeton } from '@teamslot/ui/auth/role'

export const estAdmin = (): boolean => roleDuJeton(session.accessToken()) === 'ADMIN'

/** Relu à chaque changement de session (connexion, rafraîchissement du jeton, déconnexion). */
export function useEstAdmin(): boolean {
  return useSyncExternalStore(session.abonner, estAdmin)
}
