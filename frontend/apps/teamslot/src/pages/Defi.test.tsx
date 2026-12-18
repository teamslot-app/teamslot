import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { cleanup, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router-dom'
import App from '../App'
import Equipes from './Equipes'
import { AuthProvider } from '@teamslot/ui/auth/AuthContext'
import { session } from '@teamslot/ui/auth/session'
import { oublierTerrains } from '../terrains/donnees'

/** SCRUM-168 : lancer un défi depuis la fiche du match, le relever depuis Mes équipes. */
const json = (corps: unknown, status = 200) =>
  new Response(JSON.stringify(corps), { status, headers: { 'Content-Type': 'application/json' } })
const probleme = (status: number, detail?: string) =>
  new Response(JSON.stringify({ type: 'https://teamslot.app/problems/x', title: 'x', status, detail }), {
    status,
    headers: { 'Content-Type': 'application/problem+json' },
  })
const mad = (centimes: number) => ({ amount: centimes, currency: 'MAD' })

const TERRAIN = { id: 't1', name: 'Five Guéliz', latitude: 31.6, longitude: -8, pricePerHour: mad(30000), acceptsOnSitePayment: true, equipment: [] }
const DEBUT = new Date(Date.now() + 26 * 3600_000).toISOString()
const MATCH = {
  id: 'm1', kind: 'FRIENDLY', visibility: 'PRIVATE', openSpots: 0, maxPlayers: 10, status: 'CONFIRMED',
  ownerId: 'u1', payerId: 'u1', slotId: 's1', venueId: 't1', startsAt: DEBUT, totalPrice: mad(30000),
}
const PARTICIPANTS = [
  { id: 'p1', matchId: 'm1', userId: 'u2', status: 'CONFIRMED' },
  { id: 'p2', matchId: 'm1', guestName: 'Yassir', status: 'CONFIRMED' },
  { id: 'p3', matchId: 'm1', userId: 'u1', status: 'CONFIRMED' },
]
const LIONS = { id: 'e1', name: 'Les Lions', createdBy: 'u1', status: 'ACTIVE', members: [{ userId: 'u1', role: 'CAPTAIN', joinedAt: DEBUT }] }
const ETAT = {
  matchId: 'm1', result: null, canSubmitResult: false, voteOpensAt: DEBUT,
  voteClosesAt: new Date(Date.now() + 50 * 3600_000).toISOString(), voteOpen: false, voteClosed: false,
  myVoteParticipantId: null, canVote: false, mvpParticipantIds: [], noShowParticipantIds: [], canReportNoShows: false,
  challenge: null, canChallenge: true,
}

type Appel = { cle: string; corps?: unknown }
function serveur(routes: Record<string, (r: Request) => Response | Promise<Response>>) {
  const appels: Appel[] = []
  const toutes = {
    'GET /api/v1/venues': () => json({ content: [TERRAIN], page: 0, size: 50, totalElements: 1 }),
    'GET /api/v1/notifications': () => json({ items: [] }),
    'GET /api/v1/matches/m1': () => json(MATCH),
    'GET /api/v1/matches/m1/participants': () => json(PARTICIPANTS),
    'GET /api/v1/matches/m1/join-requests': () => json([]),
    'GET /api/v1/teams': () => json([LIONS]),
    'GET /api/v1/payments/m1': () => probleme(403),
    'GET /api/v1/users/me': () => json({ id: 'u1', displayName: 'Laila' }),
    ...routes,
  } as Record<string, (r: Request) => Response | Promise<Response>>
  vi.spyOn(globalThis, 'fetch').mockImplementation(async (entree) => {
    const requete = entree as Request
    const cle = `${requete.method} ${new URL(requete.url).pathname}`
    const corps = requete.headers.get('Content-Type')?.includes('json') ? await requete.clone().json() : undefined
    appels.push({ cle, corps })
    const route = toutes[cle]
    return route ? route(requete) : probleme(500)
  })
  return appels
}

const rendre = () =>
  render(
    <MemoryRouter initialEntries={['/matchs/m1']}>
      <AuthProvider>
        <App />
      </AuthProvider>
    </MemoryRouter>,
  )

const jeton = `en-tete.${btoa(JSON.stringify({ sub: 'u1', role: 'PLAYER' }))}.signature`
beforeEach(() => {
  oublierTerrains()
  session.ouvrir({ accessToken: jeton, refreshToken: 'r' })
})
afterEach(() => {
  cleanup()
  vi.restoreAllMocks()
  session.fermer()
})

describe('défis entre équipes', () => {
  it('l’organisateur capitaine lance un défi public, puis la page dit qu’il attend un adversaire', async () => {
    let defi: unknown = null
    const appels = serveur({
      'GET /api/v1/matches/m1/competition': () => json({ ...ETAT, challenge: defi, canChallenge: defi === null }),
      'POST /api/v1/matches/m1/challenge': () => {
        defi = { teamId: 'e1', opponentTeamId: null, visibility: 'PUBLIC', status: 'POSTED' }
        return json(MATCH)
      },
    })
    const u = userEvent.setup()
    rendre()

    await u.click(await screen.findByRole('button', { name: 'Lancer un défi public avec Les Lions' }))

    expect(await screen.findByText(/Défi public de Les Lions : en attente d’une équipe adverse/)).toBeTruthy()
    expect(appels.find((a) => a.cle === 'POST /api/v1/matches/m1/challenge')?.corps).toEqual({
      teamId: 'e1',
      visibility: 'PUBLIC',
    })
    expect(screen.queryByRole('button', { name: /Lancer un défi/ })).toBeNull()
  })

  it('défi accepté : les deux équipes sont nommées', async () => {
    serveur({
      'GET /api/v1/matches/m1/competition': () =>
        json({ ...ETAT, canChallenge: false, challenge: { teamId: 'e1', opponentTeamId: 'e2', visibility: 'PUBLIC', status: 'ACCEPTED' } }),
      'GET /api/v1/teams/e2': () => json({ id: 'e2', name: 'Atlas FC', members: [] }),
    })
    rendre()

    expect(await screen.findByText(/Match entre équipes/)).toBeTruthy()
    expect(screen.getByText('Atlas FC')).toBeTruthy()
  })

  it('un autre capitaine relève le défi depuis Mes équipes', async () => {
    let accepte = false
    const appels = serveur({
      'GET /api/v1/invitations': () => json([]),
      'GET /api/v1/matches/challenges': () =>
        json(accepte ? [] : [{ matchId: 'm9', teamId: 'e2', opponentTeamId: null, visibility: 'PUBLIC', startsAt: DEBUT, venueId: 't1' }]),
      'GET /api/v1/teams/e2': () => json({ id: 'e2', name: 'Atlas FC', members: [] }),
      'POST /api/v1/matches/m9/challenge/accept': () => {
        accepte = true
        return json(MATCH)
      },
    })
    const u = userEvent.setup()
    render(<Equipes />)

    expect(await screen.findByRole('heading', { name: 'Défis à relever' })).toBeTruthy()
    await u.click(screen.getByRole('button', { name: 'Accepter le défi' }))

    expect(await screen.findByText('Défi accepté : Les Lions jouera contre Atlas FC.')).toBeTruthy()
    expect(appels.find((a) => a.cle === 'POST /api/v1/matches/m9/challenge/accept')?.corps).toEqual({ teamId: 'e1' })
  })
})
