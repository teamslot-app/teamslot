import { createApi } from '@teamslot/shared'
import { fireEvent, render, screen } from '@testing-library/react-native'
import * as Location from 'expo-location'
import Discussion from '../app/(connecte)/matchs/discussion/[matchId]'
import Discussions from '../app/(connecte)/matchs/discussions'
import Proximite from '../app/(connecte)/terrains/proximite'
import { fusionner } from '../src/messages/useDiscussion'
import { oublierTerrains } from '../src/terrains/donnees'

let mockCles = 0
let mockParametres: Record<string, string> = {}
jest.mock('expo-router', () => ({
  router: { push: jest.fn(), back: jest.fn(), navigate: jest.fn() },
  Redirect: () => null,
  useLocalSearchParams: () => mockParametres,
  // l'écran est « au premier plan » dès son affichage
  useFocusEffect: function useFocusEffect(effet: () => void | (() => void)) {
    const { useEffect } = jest.requireActual<typeof import('react')>('react')
    useEffect(effet, [effet])
  },
}))
jest.mock('expo-crypto', () => ({ randomUUID: jest.fn(() => `cle-${++mockCles}`) }))
jest.mock('expo-location', () => ({
  Accuracy: { Low: 2 },
  requestForegroundPermissionsAsync: jest.fn(),
  getCurrentPositionAsync: jest.fn(),
}))

type Route = (url: URL, requete: Request) => Response | null
let routes: Route[] = []
const requetes: Request[] = []

const json = (corps: unknown, status = 200) =>
  new Response(JSON.stringify(corps), {
    status,
    headers: { 'Content-Type': status >= 400 ? 'application/problem+json' : 'application/json' },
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
  (methode: string, chemin: string, reponse: () => Response): Route =>
  (url, requete) =>
    requete.method === methode && url.pathname === chemin ? reponse() : null

const message = (id: string, senderId: string, content: string, minute: number) => ({
  id,
  clientMessageId: `cle-${id}`,
  matchId: 'm1',
  senderId,
  content,
  sentAt: `2027-01-02T10:${String(minute).padStart(2, '0')}:00Z`,
})

beforeEach(() => {
  jest.clearAllMocks()
  oublierTerrains()
  mockCles = 0
  requetes.length = 0
  mockParametres = { matchId: 'm1' }
  routes = [chemin('GET', '/api/v1/users/me', () => json({ id: 'moi' }))]
})

it('fusionner : sans doublon, dans l’ordre d’envoi', () => {
  const a = message('a', 'moi', 'A', 1)
  const b = message('b', 'moi', 'B', 2)
  expect(fusionner([b], [a, b]).map((m) => m.id)).toEqual(['a', 'b'])
})

it('discussions : aperçu, non lus, lien vers le fil', async () => {
  routes.push(
    chemin('GET', '/api/v1/conversations', () =>
      json({
        items: [
          {
            matchId: 'm1',
            lastActivityAt: '2027-01-02T10:00:00Z',
            unreadCount: 3,
            lastMessage: { contentPreview: 'On se retrouve à 18 h' },
          },
        ],
        nextCursor: null,
      }),
    ),
  )
  await render(<Discussions />)

  expect(await screen.findByText('On se retrouve à 18 h')).toBeOnTheScreen()
  expect(screen.getByRole('button', { name: /3 non lus/ })).toBeOnTheScreen()
})

it('fil : les messages, marqués lus, puis un renvoi sans doublon après un échec', async () => {
  let essais = 0
  routes.push(
    chemin('GET', '/api/v1/matches/m1/messages', () =>
      json({ items: [message('x1', 'autre', 'Salut', 1)], olderCursor: null, newerCursor: 'c1' }),
    ),
    chemin('POST', '/api/v1/matches/m1/read', () => new Response(null, { status: 204 })),
    chemin('POST', '/api/v1/matches/m1/messages', () =>
      ++essais === 1 ? json({}, 503) : json(message('x2', 'moi', 'Présent', 2), 201),
    ),
  )
  await render(<Discussion />)

  expect(await screen.findByText('Salut')).toBeOnTheScreen()
  expect(screen.getByText(/^Joueur 1/)).toBeOnTheScreen()
  const lecture = requetes.find((r) => r.url.endsWith('/read'))
  expect(await lecture?.clone().json()).toEqual({ upToMessageId: 'x1' })

  await fireEvent.changeText(screen.getByLabelText('Ton message'), '  Présent ')
  await fireEvent.press(screen.getByRole('button', { name: 'Envoyer' }))
  expect(await screen.findByText(/réessayer sans créer de doublon/)).toBeOnTheScreen()
  await fireEvent.press(screen.getByRole('button', { name: 'Envoyer' }))
  expect(await screen.findByText(/^Toi/)).toBeOnTheScreen()

  const envois = requetes.filter((r) => r.method === 'POST' && r.url.endsWith('/messages'))
  const corps = await Promise.all(envois.map((r) => r.clone().json()))
  expect(corps).toEqual([
    { clientMessageId: 'cle-1', content: 'Présent' },
    { clientMessageId: 'cle-1', content: 'Présent' },
  ])
})

it('fil : un joueur qui ne participe pas au match ne peut ni lire ni écrire', async () => {
  routes.push(chemin('GET', '/api/v1/matches/m1/messages', () => json({}, 403)))
  await render(<Discussion />)

  expect(await screen.findByText(/n’est pas disponible pour ton compte/)).toBeOnTheScreen()
  expect(screen.queryByLabelText('Ton message')).toBeNull()
})

it('près de moi : position arrondie avant l’envoi', async () => {
  jest
    .mocked(Location.requestForegroundPermissionsAsync)
    .mockResolvedValue({ granted: true } as Location.LocationPermissionResponse)
  jest.mocked(Location.getCurrentPositionAsync).mockResolvedValue({
    coords: { latitude: 31.634567, longitude: -8.012345 },
  } as Location.LocationObject)
  routes.push(
    chemin('GET', '/api/v1/search/venues', () =>
      json({
        content: [
          {
            venueId: 'v1',
            name: 'Terrain Atlas',
            distanceMeters: 850,
            pricePerHour: { amount: 15000, currency: 'MAD' },
            acceptsOnSitePayment: true,
          },
        ],
        totalElements: 1,
        page: 0,
        size: 12,
      }),
    ),
  )
  await render(<Proximite />)
  await fireEvent.press(screen.getByRole('button', { name: 'Autour de moi' }))

  expect(await screen.findByText('Terrain Atlas')).toBeOnTheScreen()
  expect(screen.getByText(/850 m/)).toBeOnTheScreen()
  const url = new URL(requetes.find((r) => r.url.includes('/search/'))?.url ?? '')
  expect([url.searchParams.get('lat'), url.searchParams.get('lon')]).toEqual(['31.635', '-8.012'])
})

it('près de moi : position refusée, aucune recherche ne part', async () => {
  jest
    .mocked(Location.requestForegroundPermissionsAsync)
    .mockResolvedValue({ granted: false } as Location.LocationPermissionResponse)
  await render(<Proximite />)
  await fireEvent.press(screen.getByRole('button', { name: 'Autour de moi' }))

  expect(await screen.findByText(/Position refusée/)).toBeOnTheScreen()
  expect(requetes.some((r) => r.url.includes('/search/'))).toBe(false)
})
