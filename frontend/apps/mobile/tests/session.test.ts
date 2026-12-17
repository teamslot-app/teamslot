import { coffre, deleteItemAsync, optionsVues } from '../__mocks__/expo-secure-store'

import { avecRafraichissement } from '../src/api'
import { session } from '../src/auth/session'

const json = (corps: unknown, status = 200) =>
  new Response(JSON.stringify(corps), { status, headers: { 'Content-Type': 'application/json' } })

describe('session (jetons du joueur)', () => {
  const fetchOriginal = globalThis.fetch

  beforeEach(async () => {
    session.configurer('https://api.exemple.ma')
    await session.fermer()
    coffre.clear()
    optionsVues.length = 0
    jest.clearAllMocks()
  })

  afterAll(() => {
    globalThis.fetch = fetchOriginal
  })

  it('ouvrir : jeton d’accès en mémoire, refresh dans le coffre (déverrouillé, cet appareil seulement)', async () => {
    await session.ouvrir({ accessToken: 'acces-1', refreshToken: 'refresh-1' })

    expect(session.accessToken()).toBe('acces-1')
    expect(coffre.get('teamslot.refresh')).toBe('refresh-1')
    expect(optionsVues).toContainEqual({ keychainAccessible: 'WHEN_UNLOCKED_THIS_DEVICE_ONLY' })
    expect(coffre.has('acces-1')).toBe(false)
    expect([...coffre.values()]).not.toContain('acces-1')
  })

  it('fermer : vide la mémoire ET supprime l’entrée du coffre', async () => {
    await session.ouvrir({ accessToken: 'acces-1', refreshToken: 'refresh-1' })

    await session.fermer()

    expect(session.estConnecte()).toBe(false)
    expect(coffre.size).toBe(0)
    expect(deleteItemAsync).toHaveBeenCalled()
  })

  it('restaurer : refresh trouvé dans le coffre → nouvelle session demandée au serveur', async () => {
    coffre.set('teamslot.refresh', 'refresh-ancien')
    const appels: { url: string; corps: string }[] = []
    globalThis.fetch = jest.fn(async (url: RequestInfo | URL, init?: RequestInit) => {
      appels.push({ url: String(url), corps: String(init?.body) })
      return json({ accessToken: 'acces-2', refreshToken: 'refresh-2', expiresIn: 900 })
    }) as typeof fetch

    await expect(session.restaurer()).resolves.toBe(true)

    expect(appels).toEqual([
      {
        url: 'https://api.exemple.ma/api/v1/auth/refresh',
        corps: JSON.stringify({ refreshToken: 'refresh-ancien' }),
      },
    ])
    expect(session.accessToken()).toBe('acces-2')
    expect(coffre.get('teamslot.refresh')).toBe('refresh-2')
  })

  it('restaurer : refresh refusé (expiré ou révoqué) → coffre effacé, pas de session', async () => {
    coffre.set('teamslot.refresh', 'refresh-expire')
    globalThis.fetch = jest.fn(async () => json({}, 401)) as typeof fetch

    await expect(session.restaurer()).resolves.toBe(false)

    expect(session.estConnecte()).toBe(false)
    expect(coffre.size).toBe(0)
  })

  it('restaurer : serveur injoignable → pas de session, mais le jeton reste pour la prochaine fois', async () => {
    coffre.set('teamslot.refresh', 'refresh-ok')
    globalThis.fetch = jest.fn(async () => {
      throw new TypeError('Network request failed')
    }) as typeof fetch

    await expect(session.restaurer()).resolves.toBe(false)

    expect(session.estConnecte()).toBe(false)
    expect(coffre.get('teamslot.refresh')).toBe('refresh-ok')
  })

  it('restaurer : serveur muet → abandon au bout de 10 s, jamais d’attente sans fin', async () => {
    jest.useFakeTimers()
    coffre.set('teamslot.refresh', 'refresh-ok')
    globalThis.fetch = jest.fn(
      (_url: unknown, init?: RequestInit) =>
        new Promise<Response>((_, rejeter) =>
          init?.signal?.addEventListener('abort', () => rejeter(new Error('abort'))),
        ),
    ) as typeof fetch

    const resultat = session.restaurer()
    await jest.advanceTimersByTimeAsync(10_000)

    await expect(resultat).resolves.toBe(false)
    jest.useRealTimers()
  })

  it('restaurer : coffre vide → aucun appel réseau', async () => {
    globalThis.fetch = jest.fn() as typeof fetch

    await expect(session.restaurer()).resolves.toBe(false)

    expect(globalThis.fetch).not.toHaveBeenCalled()
  })
})

describe('avecRafraichissement (401 → refresh → requête rejouée une fois)', () => {
  const fetchOriginal = globalThis.fetch

  beforeEach(async () => {
    session.configurer('https://api.exemple.ma')
    await session.ouvrir({ accessToken: 'acces-perime', refreshToken: 'refresh-1' })
  })

  afterAll(() => {
    globalThis.fetch = fetchOriginal
  })

  const requete = () =>
    new Request('https://api.exemple.ma/api/v1/matches', {
      method: 'POST',
      headers: { Authorization: 'Bearer acces-perime', 'Content-Type': 'application/json' },
      body: JSON.stringify({ slotId: 'creneau-1' }),
    })

  it('rafraîchit puis rejoue la requête avec le nouveau jeton et le même corps', async () => {
    globalThis.fetch = jest.fn(async () =>
      json({ accessToken: 'acces-neuf', refreshToken: 'refresh-2', expiresIn: 900 }),
    ) as typeof fetch
    const vues: { auth: string | null; corps: string }[] = []
    const reseau = jest.fn(async (r: Request) => {
      vues.push({ auth: r.headers.get('Authorization'), corps: await r.text() })
      return vues.length === 1 ? json({}, 401) : json({ id: 'match-1' }, 201)
    })

    const reponse = await avecRafraichissement(reseau)(requete())

    expect(reponse.status).toBe(201)
    expect(vues).toEqual([
      { auth: 'Bearer acces-perime', corps: '{"slotId":"creneau-1"}' },
      { auth: 'Bearer acces-neuf', corps: '{"slotId":"creneau-1"}' },
    ])
  })

  it('refresh refusé : la session est fermée et le 401 est rendu, sans boucle', async () => {
    globalThis.fetch = jest.fn(async () => json({}, 401)) as typeof fetch
    const reseau = jest.fn(async () => json({}, 401))

    const reponse = await avecRafraichissement(reseau)(requete())

    expect(reponse.status).toBe(401)
    expect(reseau).toHaveBeenCalledTimes(1)
    expect(session.estConnecte()).toBe(false)
  })

  it('les routes /api/v1/auth/* ne sont jamais rejouées', async () => {
    globalThis.fetch = jest.fn() as typeof fetch
    const reseau = jest.fn(async () => json({}, 401))

    await avecRafraichissement(reseau)(
      new Request('https://api.exemple.ma/api/v1/auth/login', {
        method: 'POST',
        headers: { Authorization: 'Bearer acces-perime' },
        body: '{}',
      }),
    )

    expect(globalThis.fetch).not.toHaveBeenCalled()
    expect(reseau).toHaveBeenCalledTimes(1)
  })

  it('deux 401 en même temps : un seul appel à /auth/refresh', async () => {
    globalThis.fetch = jest.fn(async () =>
      json({ accessToken: 'acces-neuf', refreshToken: 'refresh-2', expiresIn: 900 }),
    ) as typeof fetch
    const reseau = jest.fn(async (r: Request) =>
      r.headers.get('Authorization') === 'Bearer acces-perime' ? json({}, 401) : json({}),
    )
    const envoyer = avecRafraichissement(reseau)

    await Promise.all([envoyer(requete()), envoyer(requete())])

    expect(globalThis.fetch).toHaveBeenCalledTimes(1)
  })
})
