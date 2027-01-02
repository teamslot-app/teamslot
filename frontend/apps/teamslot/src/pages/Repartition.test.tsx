import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { cleanup, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router-dom'
import App from '../App'
import { AuthProvider } from '@teamslot/ui/auth/AuthContext'
import { session } from '@teamslot/ui/auth/session'
import { oublierTerrains } from '../terrains/donnees'

/** SCRUM-61 : l'organisateur tire au sort les deux équipes depuis la fiche du match. */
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
const ETAT = {
  matchId: 'm1', result: null, canSubmitResult: false, voteOpensAt: DEBUT,
  voteClosesAt: new Date(Date.now() + 50 * 3600_000).toISOString(), voteOpen: false, voteClosed: false,
  myVoteParticipantId: null, canVote: false, mvpParticipantIds: [], noShowParticipantIds: [], canReportNoShows: false,
  challenge: null, canChallenge: false,
}

type Appel = { cle: string; recherche: string }
function serveur(routes: Record<string, (r: Request) => Response | Promise<Response>>) {
  const appels: Appel[] = []
  const toutes = {
    'GET /api/v1/venues': () => json({ content: [TERRAIN], page: 0, size: 50, totalElements: 1 }),
    'GET /api/v1/notifications': () => json({ items: [] }),
    'GET /api/v1/matches/m1': () => json(MATCH),
    'GET /api/v1/matches/m1/competition': () => json(ETAT),
    'GET /api/v1/matches/m1/participants': () => json(PARTICIPANTS),
    'GET /api/v1/matches/m1/join-requests': () => json([]),
    'GET /api/v1/teams': () => json([]),
    'GET /api/v1/payments/m1': () => probleme(403),
    'GET /api/v1/users/me': () => json({ id: 'u1', displayName: 'Laila' }),
    ...routes,
  } as Record<string, (r: Request) => Response | Promise<Response>>
  vi.spyOn(globalThis, 'fetch').mockImplementation(async (entree) => {
    const requete = entree as Request
    const cle = `${requete.method} ${new URL(requete.url).pathname}`
    appels.push({ cle, recherche: new URL(requete.url).search })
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

describe('Répartition des équipes (SCRUM-61)', () => {
  it('tire au sort, puis affiche le côté de chaque joueur et propose de recommencer', async () => {
    let reparti = false
    const appels = serveur({
      'GET /api/v1/matches/m1/participants': () =>
        json(PARTICIPANTS.map((p, i) => (reparti ? { ...p, side: i % 2 ? 'B' : 'A' } : p))),
      'POST /api/v1/matches/m1/split': () => {
        reparti = true
        return json({ matchId: 'm1', strategy: 'random', sideA: [], sideB: [] })
      },
    })
    rendre()
    await userEvent.click(await screen.findByRole('button', { name: 'Répartir les équipes' }))

    expect(await screen.findByText('Équipes tirées au sort.')).toBeTruthy()
    expect((await screen.findAllByText(/côté [AB]$/)).length).toBe(3)
    expect(screen.getByRole('button', { name: 'Refaire le tirage' })).toBeTruthy()
    expect(appels.find((a) => a.cle === 'POST /api/v1/matches/m1/split')?.recherche).toBe('?strategy=random')
  })

  it('affiche le refus du serveur', async () => {
    serveur({ 'POST /api/v1/matches/m1/split': () => probleme(409, 'Il faut au moins deux joueurs.') })
    rendre()
    await userEvent.click(await screen.findByRole('button', { name: 'Répartir les équipes' }))
    expect(await screen.findByText('Il faut au moins deux joueurs.')).toBeTruthy()
  })

  it.each([
    ['un joueur qui n’organise pas', { 'GET /api/v1/matches/m1/join-requests': () => probleme(403) }],
    ['un match pas encore payé', { 'GET /api/v1/matches/m1': () => json({ ...MATCH, status: 'PENDING_PAYMENT' }) }],
    [
      'un match déjà commencé',
      { 'GET /api/v1/matches/m1': () => json({ ...MATCH, startsAt: new Date(Date.now() - 60_000).toISOString() }) },
    ],
  ])('pas de tirage pour %s', async (_cas, routes) => {
    serveur(routes)
    rendre()
    await screen.findByText('Yassir')
    await new Promise((r) => setTimeout(r, 50))
    expect(screen.queryByRole('button', { name: 'Répartir les équipes' })).toBeNull()
  })
})

describe('Statistiques publiques des joueurs (SCRUM-166)', () => {
  it('aide l’organisateur à décider d’une demande, sans détail des absences', async () => {
    const appels = serveur({
      'GET /api/v1/matches/m1/join-requests': () => json([{ matchId: 'm1', userId: 'u9', status: 'PENDING', requestedAt: DEBUT }]),
      'GET /api/v1/players/stats': () =>
        json({ items: [{ userId: 'u9', matchesPlayed: 4, wins: 1, mvpCount: 0, reliabilityScore: 80 }] }),
    })
    rendre()
    expect(await screen.findByText('4 matchs · 1 victoire · fiabilité 80 %')).toBeTruthy()
    const derniere = appels.filter((a) => a.cle === 'GET /api/v1/players/stats').at(-1)
    expect(decodeURIComponent(derniere?.recherche ?? '')).toBe('?userIds=u1,u2,u9')
  })
})
