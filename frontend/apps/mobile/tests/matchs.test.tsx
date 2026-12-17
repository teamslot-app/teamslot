import { createApi } from '@teamslot/shared'
import { fireEvent, render, screen } from '@testing-library/react-native'
import { router } from 'expo-router'

import PageMatch from '../app/(connecte)/matchs/[matchId]'
import MesMatchs from '../app/(connecte)/matchs/index'
import MatchsOuverts from '../app/(connecte)/matchs-ouverts'
import { messageServeur } from '../src/matchs/commun'
import { oublierTerrains } from '../src/terrains/donnees'

let mockParametres: Record<string, string> = {}
jest.mock('expo-router', () => ({
  router: { push: jest.fn(), back: jest.fn(), navigate: jest.fn() },
  Redirect: () => null,
  useLocalSearchParams: () => mockParametres,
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

const terrains = chemin('GET', '/api/v1/venues', () =>
  json({
    content: [
      {
        id: 'v1',
        name: 'Terrain Atlas',
        pricePerHour: { amount: 15000, currency: 'MAD' },
        acceptsOnSitePayment: true,
        equipment: [],
      },
    ],
  }),
)
const MATCH = {
  id: 'm1',
  venueId: 'v1',
  slotId: 's1',
  status: 'PENDING_PAYMENT',
  startsAt: '2026-12-20T18:00:00Z',
  openSpots: 0,
  maxPlayers: 10,
  totalPrice: { amount: 15000, currency: 'MAD' },
}

beforeEach(() => {
  jest.clearAllMocks()
  oublierTerrains()
  routes = [terrains]
  requetes.length = 0
  mockParametres = {}
})

it('messageServeur : le détail du serveur pour une 4xx, jamais pour une 5xx', () => {
  expect(messageServeur(409, { detail: 'Match complet.' })).toBe('Match complet.')
  expect(messageServeur(503, { detail: 'stack trace' })).toMatch(/indisponible/)
  expect(messageServeur(400, {})).toBe('Action impossible.')
})

it('mes matchs : une rangée par match, avec le nom du terrain et le statut', async () => {
  routes.push(chemin('GET', '/api/v1/matches', () => json([MATCH])))
  await render(<MesMatchs />)

  const rangee = await screen.findByRole('button', {
    name: /Terrain Atlas, En attente de paiement/,
  })
  await fireEvent.press(rangee)

  expect(router.push).toHaveBeenCalledWith('/matchs/m1')
})

it('mes matchs : liste vide, lien vers les terrains', async () => {
  routes.push(chemin('GET', '/api/v1/matches', () => json([])))
  await render(<MesMatchs />)

  await fireEvent.press(await screen.findByRole('button', { name: 'Réserver un terrain' }))

  expect(router.navigate).toHaveBeenCalledWith('/terrains')
})

it('matchs ouverts : demander à rejoindre, puis refus du serveur affiché', async () => {
  routes.push(
    chemin('GET', '/api/v1/matches/open', () =>
      json([{ id: 'm2', venueId: 'v1', startsAt: '2026-12-20T18:00:00Z', openSpots: 2 }]),
    ),
    chemin('POST', '/api/v1/matches/m2/join', () =>
      json({ detail: 'Tu as déjà demandé à rejoindre ce match.' }, 409),
    ),
  )
  await render(<MatchsOuverts />)

  expect(await screen.findByText('2 places ouvertes')).toBeOnTheScreen()
  await fireEvent.press(screen.getByRole('button', { name: 'Demander à rejoindre' }))

  expect(await screen.findByRole('alert')).toHaveTextContent(/déjà demandé/)
})

it('page d’un match : 404, message clair', async () => {
  mockParametres = { matchId: 'inconnu' }
  await render(<PageMatch />)

  expect(await screen.findByRole('alert')).toHaveTextContent(
    /Match introuvable, ou tu n’y participes pas\./,
  )
})

it('page d’un match : l’organisateur annule après confirmation', async () => {
  mockParametres = { matchId: 'm1' }
  routes.push(
    chemin('GET', '/api/v1/matches/m1', () => json(MATCH)),
    chemin('GET', '/api/v1/matches/m1/participants', () =>
      json([{ id: 'p1', guestName: 'Yassir' }]),
    ),
    chemin('GET', '/api/v1/matches/m1/join-requests', () => json([])),
    chemin('GET', '/api/v1/payments/m1', () => json({ id: 'pay1', status: 'PENDING' })),
    chemin('POST', '/api/v1/matches/m1/cancel', () => json({ ...MATCH, status: 'CANCELLED' })),
  )
  await render(<PageMatch />)

  expect(await screen.findByText('Yassir')).toBeOnTheScreen()
  expect(await screen.findByText(/Paiement : en attente/)).toBeOnTheScreen()
  await fireEvent.press(screen.getByRole('link', { name: 'Annuler le match' }))
  await fireEvent.press(screen.getByRole('button', { name: 'Oui, annuler' }))

  expect(await screen.findByText(/Match annulé/)).toBeOnTheScreen()
  expect(requetes.some((r) => r.method === 'POST' && r.url.endsWith('/cancel'))).toBe(true)
})
