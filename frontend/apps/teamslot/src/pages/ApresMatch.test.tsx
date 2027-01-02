import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { cleanup, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router-dom'
import App from '../App'
import { AuthProvider } from '@teamslot/ui/auth/AuthContext'
import { session } from '@teamslot/ui/auth/session'
import { oublierTerrains } from '../terrains/donnees'

/** Score, vote du MVP et absents sur la fiche du match (GET /matches/{id}/competition). */
const json = (corps: unknown, status = 200) =>
  new Response(JSON.stringify(corps), { status, headers: { 'Content-Type': 'application/json' } })
const probleme = (status: number, detail?: string) =>
  new Response(JSON.stringify({ type: 'https://teamslot.app/problems/x', title: 'x', status, detail }), {
    status,
    headers: { 'Content-Type': 'application/problem+json' },
  })
const mad = (centimes: number) => ({ amount: centimes, currency: 'MAD' })

const TERRAIN = { id: 't1', name: 'Five Guéliz', latitude: 31.6, longitude: -8, pricePerHour: mad(30000), acceptsOnSitePayment: true, equipment: [] }
const DEBUT = new Date(Date.now() - 2 * 3600_000).toISOString()
const MATCH = {
  id: 'm1', kind: 'FRIENDLY', visibility: 'PRIVATE', openSpots: 0, maxPlayers: 10, status: 'CONFIRMED',
  ownerId: 'u1', payerId: 'u1', slotId: 's1', venueId: 't1', startsAt: DEBUT, totalPrice: mad(30000),
}
const PARTICIPANTS = [
  { id: 'p1', matchId: 'm1', userId: 'u2', status: 'CONFIRMED' },
  { id: 'p2', matchId: 'm1', guestName: 'Yassir', status: 'CONFIRMED' },
  { id: 'p3', matchId: 'm1', userId: 'u1', status: 'CONFIRMED' },
]
const ETAT = {
  matchId: 'm1', result: null, canSubmitResult: true, voteOpensAt: DEBUT,
  voteClosesAt: new Date(Date.now() + 23 * 3600_000).toISOString(), voteOpen: true, voteClosed: false,
  myVoteParticipantId: null, canVote: true, mvpParticipantIds: [], noShowParticipantIds: [], canReportNoShows: true,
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

describe('Après le match', () => {
  it('l’organisateur saisit le score, vote (jamais pour lui-même) et signale un absent après confirmation', async () => {
    let etat: Record<string, unknown> = { ...ETAT }
    const appels = serveur({
      'GET /api/v1/matches/m1/competition': () => json(etat),
      'POST /api/v1/matches/m1/result': () => {
        etat = { ...etat, result: { scoreA: 3, scoreB: 2, status: 'CONFIRMED' }, canSubmitResult: false, canReportNoShows: false }
        return json({ matchId: 'm1', scoreA: 3, scoreB: 2, status: 'CONFIRMED' })
      },
      'POST /api/v1/matches/m1/mvp-votes': () => {
        etat = { ...etat, myVoteParticipantId: 'p2', canVote: false }
        return new Response(null, { status: 201 })
      },
    })
    const u = userEvent.setup()
    rendre()

    const vote = await screen.findByRole('form', { name: 'Voter pour le joueur du match' })
    expect(screen.queryByRole('radio', { name: 'Toi' })).toBeNull()
    expect(screen.getByRole('radio', { name: 'Joueur 01' })).toBeTruthy()
    await u.click(screen.getByRole('radio', { name: 'Yassir' }))
    await u.click(screen.getByRole('button', { name: 'Voter' }))
    expect(await screen.findByText(/Tu as voté pour Yassir/)).toBeTruthy()
    expect(vote.isConnected).toBe(false)
    expect(appels.find((a) => a.cle === 'POST /api/v1/matches/m1/mvp-votes')?.corps).toEqual({ candidateParticipantId: 'p2' })

    await u.click(screen.getByRole('checkbox', { name: 'Joueur 01' }))
    await u.click(screen.getByRole('button', { name: 'Signaler les absents' }))
    expect(screen.getByText(/Signaler 1 absent \?/)).toBeTruthy()
    expect(appels.some((a) => a.cle === 'POST /api/v1/matches/m1/no-shows')).toBe(false)

    await u.type(screen.getByLabelText('Côté A'), '3')
    await u.type(screen.getByLabelText('Côté B'), '2')
    await u.click(screen.getByRole('button', { name: 'Enregistrer le score' }))
    expect(await screen.findByText('confirmé')).toBeTruthy()
    expect(appels.find((a) => a.cle === 'POST /api/v1/matches/m1/result')?.corps).toEqual({ scoreA: 3, scoreB: 2 })
  })

  it('le vote montre le surnom des joueurs avec compte', async () => {
    serveur({
      'GET /api/v1/matches/m1/competition': () => json(ETAT),
      'GET /api/v1/users/summaries': () => json([{ id: 'u2', displayName: 'Sara', hasPhoto: false }]),
    })
    rendre()
    expect(await screen.findByRole('radio', { name: 'Sara' })).toBeTruthy()
    expect(screen.queryByRole('radio', { name: 'Joueur 01' })).toBeNull()
    expect(screen.queryByRole('radio', { name: 'Toi' })).toBeNull()
  })

  it('vote clos : affiche le MVP ; avant le match : annonce l’ouverture ; refus du serveur : rien', async () => {
    serveur({
      'GET /api/v1/matches/m1/competition': () =>
        json({ ...ETAT, voteOpen: false, voteClosed: true, canVote: false, canSubmitResult: false, canReportNoShows: false,
          result: { scoreA: 1, scoreB: 1, status: 'CONFIRMED' }, mvpParticipantIds: ['p2'] }),
    })
    rendre()
    expect(await screen.findByText('Yassir', { selector: 'strong' })).toBeTruthy()
    cleanup()
    vi.restoreAllMocks()

    const futur = new Date(Date.now() + 3600_000).toISOString()
    serveur({ 'GET /api/v1/matches/m1/competition': () => json({ ...ETAT, voteOpensAt: futur, voteOpen: false, canVote: false, canSubmitResult: false, canReportNoShows: false }) })
    rendre()
    expect(await screen.findByText(/s’ouvrent au coup d’envoi/)).toBeTruthy()
    cleanup()
    vi.restoreAllMocks()

    serveur({ 'GET /api/v1/matches/m1/competition': () => probleme(403) })
    rendre()
    expect(await screen.findByText(/Five Guéliz/)).toBeTruthy()
    expect(screen.queryByRole('heading', { name: 'Joueur du match' })).toBeNull()
  })
})
