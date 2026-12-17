import { createApi, type Api } from '@teamslot/shared'

import { session } from './auth/session'
import { apiUrl } from './config'

type Reseau = (requete: Request) => Promise<Response>

/**
 * Même règle que le web (frontend/apps/teamslot/src/api.ts) : un appel authentifié qui reçoit 401 tente UN
 * rafraîchissement, puis rejoue la requête une fois ; si le rafraîchissement échoue, la session est fermée
 * (retour à l'écran de connexion). Pas de boucle : la requête rejouée ne repasse pas par cette fonction.
 */
export function avecRafraichissement(reseau: Reseau): Reseau {
  return async (requete) => {
    const copie = requete.clone() // le corps d'une requête ne se lit qu'une fois
    const reponse = await reseau(requete)
    const authentifie = requete.headers.has('Authorization')
    const routeAuth = requete.url.includes('/api/v1/auth/')
    if (reponse.status !== 401 || !authentifie || routeAuth) return reponse
    if (!(await session.refresh())) {
      await session.fermer()
      return reponse
    }
    copie.headers.set('Authorization', `Bearer ${session.accessToken()}`)
    return reseau(copie)
  }
}

/** Client typé de la passerelle, le même que celui du web (@teamslot/shared, généré depuis docs/api). */
export function creerApi(
  baseUrl: string = apiUrl(),
  reseau: Reseau = (requete) => globalThis.fetch(requete),
): Api {
  session.configurer(baseUrl)
  return createApi({
    baseUrl,
    getToken: () => session.accessToken(),
    fetch: avecRafraichissement(reseau),
  })
}

let instance: Api | null = null

/** Client de l'application, créé au premier appel (l'adresse a déjà été vérifiée au démarrage). */
export function api(): Api {
  instance ??= creerApi()
  return instance
}
