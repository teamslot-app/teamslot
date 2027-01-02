import { createApi } from '@teamslot/shared'

import {
  ErreurAuth,
  ErreurEmailNonVerifie,
  ErreurInscription,
  renvoyerCode,
  seConnecter,
  sInscrire,
  verifierEmail,
} from '../src/auth/actions'
import { session } from '../src/auth/session'

const probleme = (status: number, type?: string, extra: object = {}) =>
  new Response(
    JSON.stringify({ type: type ? `https://teamslot.ma/problems/${type}` : undefined, ...extra }),
    {
      status,
      headers: { 'Content-Type': 'application/problem+json' },
    },
  )

/** Client branché sur une fausse passerelle qui répond toujours la même chose. */
const apiQuiRepond = (reponse: () => Response | Promise<Response>) =>
  createApi({ baseUrl: 'https://api.exemple.ma', fetch: async () => reponse() })

const DEMANDE = {
  displayName: 'Yassir',
  email: 'yassir@exemple.ma',
  phone: '+212600000000',
  phoneCountry: 'MA',
  birthDate: '2001-04-17',
  password: 'motdepasse',
}

describe('connexion (mêmes messages que le web)', () => {
  afterEach(() => session.fermer())

  it('réussie : la session est ouverte', async () => {
    const api = apiQuiRepond(
      () =>
        new Response(
          JSON.stringify({ accessToken: 'acces', refreshToken: 'refresh', expiresIn: 900 }),
          { status: 200, headers: { 'Content-Type': 'application/json' } },
        ),
    )

    await seConnecter('+212600000000', 'secret', api)

    expect(session.accessToken()).toBe('acces')
  })

  it.each([400, 401, 404])(
    '%i : un seul message, qui ne dit pas si le compte existe',
    async (status) => {
      const api = apiQuiRepond(() => probleme(status))

      await expect(seConnecter('+212600000000', 'faux', api)).rejects.toThrow(
        'Téléphone ou mot de passe incorrect',
      )
    },
  )

  it('403 email-not-verified : propose de saisir le code', async () => {
    const api = apiQuiRepond(() => probleme(403, 'email-not-verified'))

    await expect(seConnecter('+212600000000', 'secret', api)).rejects.toBeInstanceOf(
      ErreurEmailNonVerifie,
    )
  })

  it('serveur injoignable : message « indisponible »', async () => {
    const api = apiQuiRepond(() => Promise.reject(new TypeError('Network request failed')))

    await expect(seConnecter('+212600000000', 'secret', api)).rejects.toThrow(
      'Service momentanément indisponible',
    )
  })
})

describe('inscription', () => {
  it('409 : compte existant, retour à l’étape 2 (contact)', async () => {
    const api = apiQuiRepond(() => probleme(409, 'account-exists'))

    const erreur = await sInscrire(DEMANDE, api).catch((e: unknown) => e)

    expect(erreur).toBeInstanceOf(ErreurInscription)
    expect((erreur as ErreurInscription).etape).toBe(2)
    expect((erreur as Error).message).toMatch(/Un compte existe déjà/)
  })

  it('409 : surnom déjà pris, retour à l’étape 1', async () => {
    const api = apiQuiRepond(() => probleme(409, 'display-name-taken'))

    const erreur = await sInscrire(DEMANDE, api).catch((e: unknown) => e)

    expect((erreur as ErreurInscription).etape).toBe(1)
    expect((erreur as Error).message).toMatch(/Ce surnom est déjà pris/)
  })

  it('400 weak-password : règles refusées listées, retour à l’étape 3', async () => {
    const api = apiQuiRepond(() =>
      probleme(400, 'weak-password', { violations: ['trop court', 'contient ton nom'] }),
    )

    const erreur = (await sInscrire(DEMANDE, api).catch((e: unknown) => e)) as ErreurInscription

    expect(erreur.etape).toBe(3)
    expect(erreur.message).toBe('Mot de passe refusé : trop court, contient ton nom.')
  })
})

describe('vérification de l’e-mail', () => {
  it.each([
    ['invalid-code', 'Ce code n’est pas le bon'],
    ['code-expired', 'Ce code a expiré'],
    ['too-many-attempts', 'Trop d’essais'],
  ])('%s : message précis', async (type, message) => {
    const api = apiQuiRepond(() => probleme(400, type))

    await expect(verifierEmail('yassir@exemple.ma', '123456', api)).rejects.toThrow(message)
  })

  it('renvoi du code : 202 ne lève rien, 500 lève « indisponible »', async () => {
    await expect(
      renvoyerCode(
        'yassir@exemple.ma',
        apiQuiRepond(() => new Response(null, { status: 202 })),
      ),
    ).resolves.toBeUndefined()
    await expect(
      renvoyerCode(
        'yassir@exemple.ma',
        apiQuiRepond(() => probleme(500)),
      ),
    ).rejects.toBeInstanceOf(ErreurAuth)
  })
})
