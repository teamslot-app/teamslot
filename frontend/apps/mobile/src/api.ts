import { createApi, type Api } from '@teamslot/shared'

import { session } from './auth/session'
import { apiUrl } from './config'

/**
 * Client typé de la passerelle, le même que celui du web (@teamslot/shared, généré depuis docs/api).
 * Le jeton d'accès est ajouté à chaque appel (Authorization: Bearer). Le rafraîchissement sur 401
 * arrivera avec l'étape « authentification ».
 */
export function creerApi(
  baseUrl: string = apiUrl(),
  fetch?: (requete: Request) => Promise<Response>,
): Api {
  return createApi({ baseUrl, getToken: () => session.accessToken(), fetch })
}
