import { createApi } from '@teamslot/shared'
import { act, fireEvent, render, screen } from '@testing-library/react-native'
import { router } from 'expo-router'
import { Linking } from 'react-native'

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

it('mes matchs : les matchs joués restent là pour le score et le vote, une seule fois', async () => {
  const ilYa = (heures: number) => new Date(Date.now() - heures * 3600_000).toISOString()
  const enCours = { ...MATCH, id: 'm3', status: 'CONFIRMED', startsAt: ilYa(0.5) }
  routes.push((url, requete) =>
    requete.method === 'GET' && url.pathname === '/api/v1/matches'
      ? json(
          url.searchParams.get('period') === 'played'
            ? [enCours, { ...enCours, id: 'm4', startsAt: ilYa(30) }]
            : [enCours],
        )
      : null,
  )
  await render(<MesMatchs />)

  expect(await screen.findByRole('header', { name: 'Matchs joués' })).toBeTruthy()
  expect(screen.getAllByText('Score et vote du MVP →')).toHaveLength(1)
  expect(screen.getAllByText('Voir le résultat →')).toHaveLength(1)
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

const COMPETITION = {
  matchId: 'm1',
  result: null,
  canSubmitResult: true,
  voteOpensAt: '2026-12-01T18:00:00Z',
  voteClosesAt: '2026-12-02T18:00:00Z',
  voteOpen: true,
  voteClosed: false,
  myVoteParticipantId: null,
  canVote: true,
  mvpParticipantIds: [],
  noShowParticipantIds: [],
  canReportNoShows: false,
}

function matchJoue(competition: object) {
  mockParametres = { matchId: 'm1' }
  routes.push(
    chemin('GET', '/api/v1/matches/m1', () => json({ ...MATCH, status: 'CONFIRMED' })),
    chemin('GET', '/api/v1/matches/m1/participants', () =>
      json([
        { id: 'p1', userId: 'u1', status: 'CONFIRMED' },
        { id: 'p2', guestName: 'Yassir', status: 'CONFIRMED' },
      ]),
    ),
    chemin('GET', '/api/v1/matches/m1/join-requests', () => json([])),
    chemin('GET', '/api/v1/payments/m1', () => json({ id: 'pay1', status: 'COMPLETED' })),
    chemin('GET', '/api/v1/users/me', () => json({ id: 'u1' })),
    chemin('GET', '/api/v1/matches/m1/competition', () => json(competition)),
  )
}

it('après le match : saisir le score puis voter pour un autre joueur', async () => {
  matchJoue(COMPETITION)
  routes.push(
    chemin('POST', '/api/v1/matches/m1/result', () => json({ scoreA: 3, scoreB: 2 })),
    chemin('POST', '/api/v1/matches/m1/mvp-votes', () => json({})),
  )
  await render(<PageMatch />)

  await fireEvent.changeText(await screen.findByLabelText('Côté A'), '3')
  await fireEvent.changeText(screen.getByLabelText('Côté B'), '2')
  await fireEvent.press(screen.getByRole('button', { name: 'Enregistrer le score' }))
  const score = requetes.find((r) => r.method === 'POST' && r.url.endsWith('/result'))
  expect(await score?.clone().json()).toEqual({ scoreA: 3, scoreB: 2 })

  // Pas de vote pour soi-même : seul l'invité est proposé.
  expect(await screen.findByRole('radio', { name: 'Yassir' })).toBeOnTheScreen()
  expect(screen.queryByRole('radio', { name: 'Toi' })).toBeNull()
  await fireEvent.press(screen.getByRole('radio', { name: 'Yassir' }))
  await fireEvent.press(screen.getByRole('button', { name: 'Voter' }))
  const vote = requetes.find((r) => r.method === 'POST' && r.url.endsWith('/mvp-votes'))
  expect(await vote?.clone().json()).toEqual({ candidateParticipantId: 'p2' })
})

it('après le match : score confirmé et MVP élu affichés', async () => {
  matchJoue({
    ...COMPETITION,
    result: { scoreA: 4, scoreB: 1, status: 'CONFIRMED' },
    canSubmitResult: false,
    voteOpen: false,
    voteClosed: true,
    canVote: false,
    mvpParticipantIds: ['p2'],
  })
  await render(<PageMatch />)

  expect(await screen.findByText(/4 – 1/)).toBeOnTheScreen()
  expect(await screen.findByText(/MVP : Yassir/)).toBeOnTheScreen()
})

it('payer en ligne : Stripe configuré, la page Stripe s’ouvre dans le navigateur', async () => {
  const ouvrir = jest.spyOn(Linking, 'openURL').mockResolvedValue(undefined)
  mockParametres = { matchId: 'm1' }
  routes.push(
    chemin('GET', '/api/v1/matches/m1', () => json(MATCH)),
    chemin('GET', '/api/v1/matches/m1/participants', () => json([])),
    chemin('GET', '/api/v1/matches/m1/join-requests', () => json([])),
    chemin('GET', '/api/v1/payments/m1', () => json({ id: 'pay1', status: 'PENDING' })),
    chemin('POST', '/api/v1/payments/m1/checkout', () =>
      json({ checkoutUrl: 'https://checkout.stripe.com/c/pay/cs_test_1' }),
    ),
  )
  await render(<PageMatch />)

  await fireEvent.press(await screen.findByRole('button', { name: 'Payer en ligne' }))

  expect(ouvrir).toHaveBeenCalledWith('https://checkout.stripe.com/c/pay/cs_test_1')
  expect(requetes.some((r) => r.url.endsWith('/online'))).toBe(false)
  expect(await screen.findByText(/la confirmation arrive/)).toBeOnTheScreen()
})

it('retour de Stripe : le statut est relu tout seul jusqu’à la confirmation', async () => {
  jest.useFakeTimers()
  try {
    let statut = 'PENDING'
    mockParametres = { matchId: 'm1', paiement: 'stripe' }
    routes.push(
      chemin('GET', '/api/v1/matches/m1', () => json(MATCH)),
      chemin('GET', '/api/v1/matches/m1/participants', () => json([])),
      chemin('GET', '/api/v1/matches/m1/join-requests', () => json([])),
      chemin('GET', '/api/v1/payments/m1', () => json({ id: 'pay1', status: statut })),
    )
    await render(<PageMatch />)
    expect(await screen.findByText(/la confirmation arrive/)).toBeOnTheScreen()

    statut = 'COMPLETED'
    await act(async () => {
      await jest.advanceTimersByTimeAsync(4000)
    })

    expect(await screen.findByText(/payé en ligne/)).toBeOnTheScreen()
    expect(screen.queryByText(/la confirmation arrive/)).toBeNull()
  } finally {
    jest.useRealTimers()
  }
})

it('défi : l’organisateur capitaine lance un défi public', async () => {
  let defi: unknown = null
  mockParametres = { matchId: 'm1' }
  routes.push(
    chemin('GET', '/api/v1/matches/m1', () => json(MATCH)),
    chemin('GET', '/api/v1/matches/m1/participants', () => json([])),
    chemin('GET', '/api/v1/matches/m1/join-requests', () => json([])),
    chemin('GET', '/api/v1/payments/m1', () => json({ id: 'pay1', status: 'PENDING' })),
    chemin('GET', '/api/v1/users/me', () => json({ id: 'u1' })),
    chemin('GET', '/api/v1/teams', () =>
      json([{ id: 't1', name: 'Les Lions', members: [{ userId: 'u1', role: 'CAPTAIN' }] }]),
    ),
    chemin('GET', '/api/v1/matches/m1/competition', () =>
      json({
        ...COMPETITION,
        voteOpensAt: '2030-01-01T18:00:00Z',
        voteOpen: false,
        canVote: false,
        canSubmitResult: false,
        challenge: defi,
        canChallenge: defi === null,
      }),
    ),
    chemin('POST', '/api/v1/matches/m1/challenge', () => {
      defi = { teamId: 't1', opponentTeamId: null, visibility: 'PUBLIC', status: 'POSTED' }
      return json(MATCH)
    }),
  )
  await render(<PageMatch />)

  await fireEvent.press(
    await screen.findByRole('button', { name: 'Lancer un défi public avec Les Lions' }),
  )

  expect(await screen.findByText(/Défi public de Les Lions/)).toBeOnTheScreen()
  const envoi = requetes.find((r) => r.method === 'POST' && r.url.endsWith('/challenge'))
  expect(await envoi?.clone().json()).toEqual({ teamId: 't1', visibility: 'PUBLIC' })
})

it('organisateur : répartir les équipes, puis le côté de chaque joueur', async () => {
  mockParametres = { matchId: 'm1' }
  let reparti = false
  routes.push(
    chemin('GET', '/api/v1/matches/m1', () =>
      json({
        ...MATCH,
        status: 'CONFIRMED',
        startsAt: new Date(Date.now() + 86_400_000).toISOString(),
      }),
    ),
    chemin('GET', '/api/v1/matches/m1/join-requests', () => json([])),
    chemin('GET', '/api/v1/matches/m1/participants', () =>
      json([{ id: 'p1', guestName: 'Yassir', side: reparti ? 'A' : undefined }]),
    ),
    chemin('POST', '/api/v1/matches/m1/split', () => {
      reparti = true
      return json({ matchId: 'm1', strategy: 'random', sideA: [], sideB: [] })
    }),
  )
  await render(<PageMatch />)

  await fireEvent.press(await screen.findByRole('button', { name: 'Répartir les équipes' }))

  expect(await screen.findByText('Équipes tirées au sort.')).toBeOnTheScreen()
  expect(await screen.findByText(/côté A/)).toBeOnTheScreen()
  const tirage = requetes.find((r) => r.url.includes('/split'))
  expect(tirage?.url).toMatch(/\?strategy=random$/)
})

it('organisateur : fiabilité du joueur qui demande une place, en une seule requête', async () => {
  mockParametres = { matchId: 'm1' }
  routes.push(
    chemin('GET', '/api/v1/matches/m1', () => json(MATCH)),
    chemin('GET', '/api/v1/matches/m1/participants', () => json([{ id: 'p1', userId: 'u3' }])),
    chemin('GET', '/api/v1/matches/m1/join-requests', () =>
      json([{ userId: 'u2', requestedAt: '2026-12-19T10:00:00Z' }]),
    ),
    chemin('GET', '/api/v1/players/stats', () =>
      json({
        items: [
          { userId: 'u2', matchesPlayed: 12, wins: 7, mvpCount: 2, reliabilityScore: 95 },
          { userId: 'u3', matchesPlayed: 0, wins: 0, mvpCount: 0, reliabilityScore: null },
        ],
      }),
    ),
  )
  await render(<PageMatch />)

  expect(
    await screen.findByText('12 matchs · 7 victoires · MVP 2 fois · fiabilité 95 %'),
  ).toBeOnTheScreen()
  expect(screen.getByText('nouveau joueur')).toBeOnTheScreen()
  const derniere = requetes.filter((r) => r.url.includes('/players/stats')).at(-1)
  expect(decodeURIComponent(derniere?.url ?? '')).toMatch(/userIds=u2,u3$/)
})
