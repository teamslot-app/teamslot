import { createApi } from '@teamslot/shared'
import { fireEvent, render, screen } from '@testing-library/react-native'
import { router } from 'expo-router'

import Notifications from '../app/(connecte)/notifications'
import Profil from '../app/(connecte)/profil'
import { session } from '../src/auth/session'

jest.mock('expo-router', () => ({
  router: { push: jest.fn() },
  // l'écran est « au premier plan » dès son affichage
  useFocusEffect: function useFocusEffect(effet: () => void | (() => void)) {
    const { useEffect } = jest.requireActual<typeof import('react')>('react')
    // eslint-disable-next-line react-hooks/exhaustive-deps
    useEffect(effet, [])
  },
}))

type Route = (url: URL, requete: Request) => Response | null
let routes: Route[] = []
const requetes: Request[] = []

const json = (corps: unknown, status = 200) =>
  new Response(JSON.stringify(corps), {
    status,
    headers: { 'Content-Type': 'application/json' },
  })

const mockFaux = createApi({
  baseUrl: 'https://api.exemple.ma',
  fetch: async (requete: Request) => {
    requetes.push(requete)
    const url = new URL(requete.url)
    for (const r of routes) {
      const reponse = r(url, requete)
      if (reponse) return reponse
    }
    return json({}, 404)
  },
})
jest.mock('../src/api', () => ({ api: () => mockFaux }))

const chemin =
  (methode: string, c: string, reponse: () => Response): Route =>
  (url, requete) =>
    requete.method === methode && url.pathname === c ? reponse() : null

beforeEach(() => {
  jest.clearAllMocks()
  routes = []
  requetes.length = 0
})

it('notifications : types inconnus ignorés, ouvrir marque lue puis mène au match', async () => {
  routes.push(
    chemin('GET', '/api/v1/notifications', () =>
      json({
        items: [
          { id: 'n1', type: 'MATCH_CONFIRMED', matchId: 'm1', createdAt: '2026-12-17T10:00:00Z' },
          { id: 'n2', type: 'TYPE_FUTUR', matchId: 'm2', createdAt: '2026-12-17T09:00:00Z' },
        ],
      }),
    ),
    chemin('POST', '/api/v1/notifications/n1/read', () => new Response(null, { status: 204 })),
  )
  await render(<Notifications />)

  const rangee = await screen.findByRole('button', {
    name: /^Non lue : Un de tes matchs est confirmé\./,
  })
  expect(screen.queryAllByRole('button')).toHaveLength(1)
  await fireEvent.press(rangee)

  expect(requetes.some((r) => r.method === 'POST' && r.url.endsWith('/n1/read'))).toBe(true)
  expect(router.push).toHaveBeenCalledWith('/matchs/m1')
})

it('profil : numéro masqué, seul le surnom est envoyé, déconnexion', async () => {
  const profil = { id: 'u1', displayName: 'Laila', phone: '+212612345678', email: 'l@exemple.ma' }
  routes.push(
    chemin('GET', '/api/v1/users/me', () => json(profil)),
    chemin('PATCH', '/api/v1/users/me', () => json({ ...profil, displayName: 'Lili' })),
  )
  const fermer = jest.spyOn(session, 'fermer').mockResolvedValue()
  await render(<Profil />)

  expect(await screen.findByText('Laila')).toBeOnTheScreen()
  expect(screen.queryByText('+212612345678')).toBeNull()
  await fireEvent.changeText(screen.getByLabelText('Surnom'), '  Lili ')
  await fireEvent.press(screen.getByRole('button', { name: 'Enregistrer' }))

  expect(await screen.findByText('Surnom enregistré.')).toBeOnTheScreen()
  const envoi = requetes.find((r) => r.method === 'PATCH')
  expect(await envoi?.json()).toEqual({ displayName: 'Lili' })

  await fireEvent.press(screen.getByRole('button', { name: 'Se déconnecter' }))
  expect(fermer).toHaveBeenCalled()
})

it('profil : mes statistiques, avec le détail de mes absences', async () => {
  routes.push(
    chemin('GET', '/api/v1/users/me', () =>
      json({ id: 'u1', displayName: 'Moi', phone: '+212612345678' }),
    ),
    chemin('GET', '/api/v1/players/me/stats', () =>
      json({
        userId: 'u1',
        matchesPlayed: 12,
        wins: 7,
        mvpCount: 2,
        reliabilityScore: null,
        noShowCount: 1,
      }),
    ),
  )
  await render(<Profil />)

  expect(await screen.findByLabelText('Victoires : 7')).toBeOnTheScreen()
  expect(screen.getByLabelText('Fiabilité : Nouveau')).toBeOnTheScreen()
  expect(screen.getByLabelText('Absences : 1')).toBeOnTheScreen()
})
