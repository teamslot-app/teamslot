import { createApi } from '@teamslot/shared'
import { fireEvent, render, screen } from '@testing-library/react-native'

import Equipes from '../app/(connecte)/equipes'

jest.mock('expo-router', () => ({
  router: { push: jest.fn() },
  // l'écran est « au premier plan » dès son affichage, et se relit quand son effet change
  useFocusEffect: function useFocusEffect(effet: () => void | (() => void)) {
    const { useEffect } = jest.requireActual<typeof import('react')>('react')
    useEffect(effet, [effet])
  },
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

const EQUIPE = {
  id: 't1',
  name: 'Les Lions',
  city: 'Marrakech',
  members: [{ userId: 'u1', role: 'CAPTAIN' }],
}

let equipes: unknown[] = []

beforeEach(() => {
  requetes.length = 0
  equipes = []
  routes = [
    chemin('GET', '/api/v1/teams', () => json(equipes)),
    chemin('GET', '/api/v1/invitations', () => json([])),
    chemin('GET', '/api/v1/users/me', () => json({ id: 'u1' })),
  ]
})

it('aucune équipe : créer la première, je deviens capitaine', async () => {
  routes.push(
    chemin('POST', '/api/v1/teams', () => {
      equipes = [EQUIPE]
      return json(EQUIPE, 201)
    }),
  )
  await render(<Equipes />)

  expect(await screen.findByText(/aucune équipe/)).toBeOnTheScreen()
  await fireEvent.changeText(screen.getByLabelText('Nom de l’équipe'), 'Les Lions')
  await fireEvent.changeText(screen.getByLabelText('Ville (facultatif)'), 'Marrakech')
  await fireEvent.press(screen.getByRole('button', { name: 'Créer mon équipe' }))

  expect(await screen.findByText(/Équipe créée/)).toBeOnTheScreen()
  const creation = requetes.find((r) => r.method === 'POST' && r.url.endsWith('/api/v1/teams'))
  expect(await creation?.clone().json()).toEqual({ name: 'Les Lions', city: 'Marrakech' })
  expect(await screen.findByText('Capitaine')).toBeOnTheScreen()
})

it('capitaine : chercher un joueur par son surnom et l’inviter', async () => {
  equipes = [EQUIPE]
  routes.push(
    chemin('GET', '/api/v1/users', () =>
      json([
        { id: 'u1', displayName: 'Moi' },
        { id: 'u2', displayName: 'Yassir' },
      ]),
    ),
    chemin('POST', '/api/v1/teams/t1/invitations', () => json({ id: 'i1' }, 201)),
  )
  await render(<Equipes />)

  await fireEvent.changeText(await screen.findByLabelText('Surnom du joueur'), 'Yas')
  await fireEvent.press(screen.getByRole('link', { name: 'Rechercher' }))
  // un membre de l'équipe n'est pas proposé
  expect(screen.queryByRole('link', { name: 'Inviter Moi' })).toBeNull()
  await fireEvent.press(await screen.findByRole('link', { name: 'Inviter Yassir' }))

  expect(await screen.findByText('Invitation envoyée.')).toBeOnTheScreen()
  const invitation = requetes.find((r) => r.method === 'POST' && r.url.endsWith('/invitations'))
  expect(await invitation?.clone().json()).toEqual({ userId: 'u2' })
})

it('invitation reçue : accepter, refus du serveur affiché clairement', async () => {
  routes.unshift(
    chemin('GET', '/api/v1/invitations', () =>
      json([{ id: 'i9', teamId: 't9', type: 'INVITATION' }]),
    ),
    chemin('GET', '/api/v1/teams/t9', () => json({ id: 't9', name: 'Atlas FC' })),
    chemin('POST', '/api/v1/invitations/i9/accept', () => json({}, 409)),
  )
  await render(<Equipes />)

  expect(await screen.findByText('Atlas FC')).toBeOnTheScreen()
  await fireEvent.press(screen.getByRole('button', { name: 'Accepter' }))

  expect(await screen.findByRole('alert')).toHaveTextContent(/déjà changé/)
})

it('serveur indisponible : message et Réessayer', async () => {
  routes = [chemin('GET', '/api/v1/teams', () => json({}, 503))]
  await render(<Equipes />)

  expect(await screen.findByRole('alert')).toHaveTextContent(/Impossible de charger les équipes/)
  expect(screen.getByRole('link', { name: 'Réessayer' })).toBeOnTheScreen()
})

it('capitaine : relever un défi public d’une autre équipe', async () => {
  equipes = [EQUIPE]
  let accepte = false
  routes.unshift(
    chemin('GET', '/api/v1/matches/challenges', () =>
      json(
        accepte
          ? []
          : [
              {
                matchId: 'm9',
                teamId: 't2',
                opponentTeamId: null,
                visibility: 'PUBLIC',
                startsAt: '2026-12-20T18:00:00Z',
              },
            ],
      ),
    ),
    chemin('GET', '/api/v1/teams/t2', () => json({ id: 't2', name: 'Atlas FC' })),
    chemin('POST', '/api/v1/matches/m9/challenge/accept', () => {
      accepte = true
      return json({})
    }),
  )
  await render(<Equipes />)

  expect(await screen.findByText('Défis à relever')).toBeOnTheScreen()
  await fireEvent.press(screen.getByRole('button', { name: 'Accepter le défi' }))

  expect(
    await screen.findByText('Défi accepté : Les Lions jouera contre Atlas FC.'),
  ).toBeOnTheScreen()
  const acceptation = requetes.find((r) => r.method === 'POST' && r.url.endsWith('/accept'))
  expect(await acceptation?.clone().json()).toEqual({ teamId: 't1' })
})

it('montre le bilan de l’équipe dans ses matchs entre équipes (SCRUM-169)', async () => {
  equipes = [EQUIPE]
  routes.push(
    chemin('GET', '/api/v1/team-stats/t1', () =>
      json({
        teamId: 't1',
        matchesPlayed: 3,
        wins: 2,
        draws: 0,
        losses: 1,
        goalsFor: 9,
        goalsAgainst: 5,
      }),
    ),
  )
  await render(<Equipes />)

  expect(await screen.findByLabelText('Bilan de l’équipe')).toBeOnTheScreen()
  expect(screen.getByText('Victoires')).toBeOnTheScreen()
  expect(screen.getByText('9')).toBeOnTheScreen()
})

const CODE = '0b9f6c1e-5a77-4a3e-9d0b-2f1f6a3c9e10'

it('rejoindre une équipe avec le lien du capitaine : montrée d’abord, demandée ensuite', async () => {
  routes.push(
    chemin('GET', `/api/v1/teams/${CODE}`, () =>
      json({ id: CODE, name: 'Atlas FC', city: 'Rabat', members: [] }),
    ),
    chemin('POST', `/api/v1/teams/${CODE}/join-requests`, () => json({ id: 'i2' }, 201)),
  )
  await render(<Equipes />)

  await fireEvent.changeText(
    await screen.findByLabelText('Code ou lien de l’équipe'),
    `https://exemple.ma/equipes?rejoindre=${CODE}`,
  )
  await fireEvent.press(screen.getByRole('button', { name: 'Trouver l’équipe' }))
  expect(await screen.findByText('Atlas FC')).toBeOnTheScreen()
  expect(requetes.some((r) => r.method === 'POST')).toBe(false)
  await fireEvent.press(screen.getByRole('button', { name: 'Demander à rejoindre' }))

  expect(await screen.findByText(/Demande envoyée/)).toBeOnTheScreen()
})

it('capitaine : passer le brassard à un membre, après confirmation', async () => {
  equipes = [{ ...EQUIPE, members: [...EQUIPE.members, { userId: 'u2', role: 'MEMBER' }] }]
  routes.push(
    chemin('GET', '/api/v1/users', () => json([{ id: 'u2', displayName: 'Yassir' }])),
    chemin('POST', '/api/v1/teams/t1/captain', () => json(EQUIPE)),
  )
  await render(<Equipes />)

  await fireEvent.changeText(await screen.findByLabelText('Surnom du joueur'), 'Yas')
  await fireEvent.press(screen.getByRole('link', { name: 'Rechercher' }))
  await fireEvent.press(await screen.findByRole('link', { name: 'Nommer Yassir capitaine' }))
  expect(requetes.some((r) => r.method === 'POST')).toBe(false)
  await fireEvent.press(screen.getByRole('button', { name: 'Confirmer le nouveau capitaine' }))

  expect(await screen.findByText('Yassir est le nouveau capitaine.')).toBeOnTheScreen()
  const requete = requetes.find((r) => r.url.endsWith('/captain'))
  expect(await requete?.clone().json()).toEqual({ userId: 'u2' })
})
