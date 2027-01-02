import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router-dom'
import App from '../App'
import { formatHeure } from '../format'
import { AuthProvider } from '@teamslot/ui/auth/AuthContext'
import { session } from '@teamslot/ui/auth/session'
import { oublierTerrains } from '../terrains/donnees'

/** SCRUM-154 : seconde moitié de la plateforme joueur (reprise de apps/web), avec les cas de refus du serveur. */
const json = (corps: unknown, status = 200) =>
  new Response(JSON.stringify(corps), { status, headers: { 'Content-Type': 'application/json' } })
const probleme = (status: number, detail?: string) =>
  new Response(JSON.stringify({ type: 'https://teamslot.app/problems/x', title: 'x', status, detail }), {
    status,
    headers: { 'Content-Type': 'application/problem+json' },
  })
const vide = () => new Response(null, { status: 204 })
const mad = (centimes: number) => ({ amount: centimes, currency: 'MAD' })

const TERRAIN = { id: 't1', name: 'Five Guéliz', latitude: 31.6, longitude: -8, pricePerHour: mad(30000), acceptsOnSitePayment: true, equipment: [] }
const MATCH = {
  id: 'm1',
  kind: 'FRIENDLY',
  visibility: 'PRIVATE',
  openSpots: 0,
  maxPlayers: 10,
  status: 'PENDING_PAYMENT',
  ownerId: 'u1',
  payerId: 'u1',
  slotId: 's1',
  venueId: 't1',
  startsAt: '2030-06-10T19:00:00Z',
  totalPrice: mad(30000),
}

type Appel = { cle: string; recherche: string; corps?: unknown }
type Route = (requete: Request) => Response | Promise<Response>

/** Faux serveur : une réponse par « MÉTHODE chemin ». La liste des terrains et les notifications ont une valeur par défaut. */
function serveur(routes: Record<string, Route>) {
  const appels: Appel[] = []
  const toutes: Record<string, Route> = {
    'GET /api/v1/venues': () => json({ content: [TERRAIN], page: 0, size: 50, totalElements: 1 }),
    'GET /api/v1/notifications': () => json({ items: [] }),
    ...routes,
  }
  vi.spyOn(globalThis, 'fetch').mockImplementation(async (entree) => {
    const requete = entree as Request
    const url = new URL(requete.url)
    const cle = `${requete.method} ${url.pathname}`
    const corps = requete.headers.get('Content-Type')?.includes('json') ? await requete.clone().json() : undefined
    appels.push({ cle, recherche: url.search, corps })
    const route = toutes[cle]
    return route ? route(requete) : probleme(500)
  })
  return appels
}

function rendre(chemin: string) {
  return render(
    <MemoryRouter initialEntries={[chemin]}>
      <AuthProvider>
        <App />
      </AuthProvider>
    </MemoryRouter>,
  )
}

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

describe('Mes matchs', () => {
  it('liste mes matchs avec le terrain et le statut en toutes lettres, chacun mène à sa page', async () => {
    serveur({ 'GET /api/v1/matches': () => json([MATCH, { ...MATCH, id: 'm2', status: 'CANCELLED' }]) })
    rendre('/mes-matchs')
    const liens = await screen.findAllByRole('link', { name: /lundi 10 juin à 20:00|lundi 10 juin à 19:00/ })
    expect(liens).toHaveLength(2)
    expect(liens[0].getAttribute('href')).toBe('/matchs/m1')
    expect(await screen.findByText(/Five Guéliz · En attente de paiement/)).toBeTruthy()
    expect(screen.getByText(/Five Guéliz · Annulé/)).toBeTruthy()
    // chiffres clés : le match annulé ne compte pas
    expect(screen.getByText('match à venir').previousElementSibling?.textContent).toBe('1')
    expect(screen.getByText('en attente de paiement').previousElementSibling?.textContent).toBe('1')
  })

  it('matchs joués : le vote se retrouve après le coup d’envoi, puis le résultat ; un match en cours n’apparaît qu’une fois', async () => {
    const ilYa = (heures: number) => new Date(Date.now() - heures * 3600_000).toISOString()
    const enCours = { ...MATCH, id: 'm3', status: 'CONFIRMED', startsAt: ilYa(0.5) }
    const appels = serveur({
      'GET /api/v1/matches': (r) =>
        json(
          new URL(r.url).searchParams.get('period') === 'played'
            ? [enCours, { ...enCours, id: 'm4', startsAt: ilYa(20) }, { ...enCours, id: 'm5', startsAt: ilYa(30) }, MATCH]
            : [enCours, MATCH],
        ),
    })
    rendre('/mes-matchs')
    const joues = within(await screen.findByRole('region', { name: 'Matchs joués' }))
    const liens = joues.getAllByRole('link')
    // MATCH commence en 2030 : jamais montré comme joué, même si un ancien serveur ignore « period »
    expect(liens.map((l) => l.getAttribute('href'))).toEqual(['/matchs/m3', '/matchs/m4', '/matchs/m5'])
    expect(joues.getAllByText('Score et vote du MVP')).toHaveLength(2)
    expect(joues.getAllByText('Voir le résultat')).toHaveLength(1)
    expect(screen.getAllByRole('link').filter((l) => l.getAttribute('href') === '/matchs/m3')).toHaveLength(1)
    expect(appels.filter((a) => a.cle === 'GET /api/v1/matches').map((a) => a.recherche)).toEqual(['', '?period=played'])
  })

  it('aucun match : lien vers les terrains ; erreur : message et « Réessayer »', async () => {
    let reponse = probleme(500)
    serveur({ 'GET /api/v1/matches': () => reponse })
    const u = userEvent.setup()
    rendre('/mes-matchs')
    expect(await screen.findByRole('alert')).toBeTruthy()
    reponse = json([])
    await u.click(screen.getByRole('button', { name: 'Réessayer' }))
    expect(await screen.findByRole('link', { name: 'Réserver un terrain' })).toBeTruthy()
  })
})

describe('Matchs ouverts', () => {
  it('demande à rejoindre (aucun corps envoyé), puis attend l’organisateur ; un refus affiche le message du serveur', async () => {
    const appels = serveur({
      'GET /api/v1/matches/open': () =>
        json([
          { id: 'o1', venueId: 't1', startsAt: '2030-06-10T19:00:00Z', openSpots: 2, maxPlayers: 10 },
          { id: 'o2', venueId: 't1', startsAt: '2030-06-10T20:00:00Z', openSpots: 1, maxPlayers: 10 },
        ]),
      'POST /api/v1/matches/o1/join': () => json({}, 201),
      'POST /api/v1/matches/o2/join': () => probleme(409, 'Tu as déjà demandé à rejoindre ce match.'),
    })
    const u = userEvent.setup()
    rendre('/matchs-ouverts')

    const boutons = await screen.findAllByRole('button', { name: 'Demander à rejoindre' })
    await u.click(boutons[0])
    expect(await screen.findByText('Demande envoyée : l’organisateur doit accepter.')).toBeTruthy()
    await u.click(screen.getByRole('button', { name: 'Demander à rejoindre' }))
    expect((await screen.findByRole('alert')).textContent).toContain('Tu as déjà demandé à rejoindre ce match.')
    expect(appels.find((a) => a.cle === 'POST /api/v1/matches/o1/join')?.corps).toBeUndefined()
    expect(screen.getByText('2 places ouvertes')).toBeTruthy()
  })

  it('changer de date relit les matchs de ce jour', async () => {
    const appels = serveur({ 'GET /api/v1/matches/open': () => json([]) })
    rendre('/matchs-ouverts')
    expect(await screen.findByText('Aucun match ne cherche de joueurs ce jour-là.')).toBeTruthy()
    fireEvent.change(screen.getByLabelText('Date'), { target: { value: '2030-06-11' } })
    await screen.findByText('Aucun match ne cherche de joueurs ce jour-là.')
    expect(appels.filter((a) => a.cle === 'GET /api/v1/matches/open').at(-1)?.recherche).toBe('?date=2030-06-11')
  })
})

describe('Mon profil', () => {
  it('n’envoie que le surnom (jamais le profil entier) et affiche l’enregistrement', async () => {
    const appels = serveur({
      'GET /api/v1/users/me': () => json({ id: 'u1', phone: '+212600000123', displayName: 'Yassir' }),
      'PATCH /api/v1/users/me': async (r) => json({ id: 'u1', phone: '+212600000123', ...(await r.json()) }),
    })
    const u = userEvent.setup()
    rendre('/profil')

    const champ = await screen.findByLabelText('Surnom')
    // numéro masqué par défaut (partage d'écran), affiché à la demande
    expect(screen.queryByText('+212600000123')).toBeNull()
    expect(screen.getByText('+212 ••••••• 23')).toBeTruthy()
    await u.click(screen.getByRole('button', { name: 'Afficher le numéro' }))
    expect(screen.getByText('+212600000123')).toBeTruthy()
    await u.clear(champ)
    await u.type(champ, 'Yassir10')
    await u.click(screen.getByRole('button', { name: 'Enregistrer' }))

    expect(await screen.findByText('Surnom enregistré.')).toBeTruthy()
    expect(appels.find((a) => a.cle === 'PATCH /api/v1/users/me')?.corps).toEqual({ displayName: 'Yassir10' })
  })

  it('surnom vide : bouton désactivé ; refus du serveur : message', async () => {
    serveur({
      'GET /api/v1/users/me': () => json({ id: 'u1', phone: '+212600000123', displayName: 'Yassir' }),
      'PATCH /api/v1/users/me': () => probleme(400),
    })
    const u = userEvent.setup()
    rendre('/profil')
    const champ = await screen.findByLabelText('Surnom')
    await u.clear(champ)
    expect((screen.getByRole('button', { name: 'Enregistrer' }) as HTMLButtonElement).disabled).toBe(true)
    await u.type(champ, 'Yo')
    await u.click(screen.getByRole('button', { name: 'Enregistrer' }))
    expect((await screen.findByRole('alert')).textContent).toMatch(/Surnom non enregistré/)
  })
})

describe('Notifications', () => {
  const NOTIFS = {
    items: [
      { id: 'n1', type: 'MATCH_CONFIRMED', matchId: 'm1', createdAt: '2030-06-09T10:00:00Z' },
      { id: 'n2', type: 'MATCH_JOIN_ACCEPTED', matchId: 'm1', createdAt: '2030-06-08T10:00:00Z', readAt: '2030-06-08T11:00:00Z' },
      { id: 'n3', type: 'TYPE_FUTUR_INCONNU', matchId: 'm1', createdAt: '2030-06-07T10:00:00Z' },
    ],
  }

  it('la cloche annonce les non lues ; un type inconnu est ignoré', async () => {
    serveur({ 'GET /api/v1/notifications': () => json(NOTIFS), 'GET /api/v1/matches': () => json([]) })
    rendre('/mes-matchs')
    expect(await screen.findByRole('link', { name: 'Notifications, 1 non lue' })).toBeTruthy()
  })

  it('ouvrir une notification la marque comme lue puis mène au match', async () => {
    const appels = serveur({
      'GET /api/v1/notifications': () => json(NOTIFS),
      'POST /api/v1/notifications/n1/read': vide,
      'GET /api/v1/matches/m1': () => json(MATCH),
      'GET /api/v1/matches/m1/participants': () => json([]),
      'GET /api/v1/matches/m1/join-requests': () => probleme(403),
      'GET /api/v1/payments/m1': () => probleme(403),
    })
    const u = userEvent.setup()
    rendre('/notifications')

    expect(screen.queryByText(/TYPE_FUTUR/)).toBeNull()
    await u.click(await screen.findByRole('button', { name: /Non lue.*Un de tes matchs est confirmé/ }))

    expect(await screen.findByRole('heading', { name: 'Ton match' })).toBeTruthy()
    expect(appels.map((a) => a.cle)).toContain('POST /api/v1/notifications/n1/read')
  })
})

describe('Page d’un match', () => {
  const organisateur = (extra: Record<string, Route> = {}) =>
    serveur({
      'GET /api/v1/matches/m1': () => json(MATCH),
      'GET /api/v1/matches/m1/participants': () => json([{ id: 'p1', guestName: 'Karim' }]),
      'GET /api/v1/matches/m1/join-requests': () => json([{ matchId: 'm1', userId: 'j9', requestedAt: '2030-06-09T18:00:00Z' }]),
      'GET /api/v1/payments/m1': () => json({ id: 'pay1', matchId: 'm1', payerId: 'u1', mode: 'ONLINE', totalAmount: mad(30000), status: 'PENDING' }),
      ...extra,
    })

  it('match introuvable ou dont je ne fais pas partie (404) : message, aucune donnée', async () => {
    serveur({
      'GET /api/v1/matches/m1': () => probleme(404),
      'GET /api/v1/matches/m1/participants': () => probleme(404),
      'GET /api/v1/matches/m1/join-requests': () => probleme(404),
      'GET /api/v1/payments/m1': () => probleme(404),
    })
    rendre('/matchs/m1')
    expect((await screen.findByRole('alert')).textContent).toMatch(/Match introuvable, ou tu n’y participes pas/)
  })

  it('simple participant : pas d’actions d’organisateur ni de paiement (le serveur répond 403)', async () => {
    serveur({
      'GET /api/v1/matches/m1': () => json(MATCH),
      'GET /api/v1/matches/m1/participants': () => json([]),
      'GET /api/v1/matches/m1/join-requests': () => probleme(403),
      'GET /api/v1/payments/m1': () => probleme(403),
    })
    rendre('/matchs/m1')
    expect(await screen.findByText(/Five Guéliz/)).toBeTruthy()
    expect(screen.queryByRole('heading', { name: 'Compléter mon groupe' })).toBeNull()
    expect(screen.queryByRole('heading', { name: 'Paiement' })).toBeNull()
    expect(screen.queryByRole('button', { name: 'Annuler le match' })).toBeNull()
    // en-tête : coup d'envoi à l'heure de Marrakech (calculée, jamais écrite en dur : le décalage dépend de tzdata)
    expect(screen.getByText('coup d’envoi').previousElementSibling?.textContent).toBe(formatHeure(MATCH.startsAt))
    expect(screen.getByText('joueurs inscrits').previousElementSibling?.textContent).toBe('0/10')
  })

  it('organisateur : ajoute un ami par son surnom seulement, ouvre des places, accepte une demande', async () => {
    const appels = organisateur({
      'POST /api/v1/matches/m1/participants': () => json({ id: 'p2', guestName: 'Ilyas' }, 201),
      'POST /api/v1/matches/m1/open-spots': async (r) => json({ ...MATCH, ...(await r.json()) }),
      'POST /api/v1/matches/m1/join-requests/j9/accept': () => json({ id: 'p3' }),
    })
    const u = userEvent.setup()
    rendre('/matchs/m1')

    await u.click(await screen.findByRole('button', { name: 'Mon ami n’a pas de compte' }))
    await u.type(screen.getByLabelText('Surnom d’un ami'), 'Ilyas')
    await u.click(screen.getByRole('button', { name: 'Ajouter cet ami' }))
    expect(await screen.findByText('Ami ajouté.')).toBeTruthy()
    expect(appels.find((a) => a.cle === 'POST /api/v1/matches/m1/participants')?.corps).toEqual({ guestName: 'Ilyas' })

    await u.type(screen.getByLabelText('Places à ouvrir'), '2')
    await u.click(screen.getByRole('button', { name: 'Ouvrir des places' }))
    expect(await screen.findByText(/Places ouvertes : d’autres joueurs/)).toBeTruthy()
    expect(appels.find((a) => a.cle === 'POST /api/v1/matches/m1/open-spots')?.corps).toEqual({ openSpots: 2 })

    await u.click(within(screen.getByRole('list', { name: 'Demandes pour rejoindre' })).getByRole('button', { name: 'Accepter' }))
    expect(await screen.findByText('Joueur ajouté au match.')).toBeTruthy()
  })

  it('organisateur : paiement sans montant envoyé ; annulation seulement après confirmation', async () => {
    const appels = organisateur({
      'POST /api/v1/payments/m1/checkout': () =>
        json({ type: 'https://teamslot.app/problems/checkout-not-available', title: 'Stripe', status: 409 }, 409),
      'POST /api/v1/payments/m1/online': () =>
        json({ id: 'pay1', matchId: 'm1', payerId: 'u1', mode: 'ONLINE', totalAmount: mad(30000), status: 'COMPLETED' }),
      'POST /api/v1/matches/m1/cancel': () => json({ ...MATCH, status: 'CANCELLED' }),
    })
    const u = userEvent.setup()
    rendre('/matchs/m1')

    await u.click(await screen.findByRole('button', { name: 'Payer en ligne' }))
    // Stripe non configuré : repli sur le paiement simulé, toujours sans montant.
    await waitFor(() => expect(appels.some((a) => a.cle === 'POST /api/v1/payments/m1/online')).toBe(true))
    expect(appels.find((a) => a.cle === 'POST /api/v1/payments/m1/online')?.corps).toBeUndefined()

    await u.click(screen.getByRole('button', { name: 'Annuler le match' }))
    expect(appels.some((a) => a.cle.endsWith('/cancel'))).toBe(false)
    await u.click(screen.getByRole('button', { name: 'Non, le garder' }))
    await u.click(screen.getByRole('button', { name: 'Annuler le match' }))
    await u.click(screen.getByRole('button', { name: 'Oui, annuler' }))
    expect(await screen.findByText(/Match annulé/)).toBeTruthy()
  })

  it('un refus du serveur (403 « seul l’organisateur… », 409 « match complet ») s’affiche tel quel', async () => {
    organisateur({
      'POST /api/v1/matches/m1/participants': () => probleme(409, 'Le match est complet.'),
      'POST /api/v1/matches/m1/open-spots': () => probleme(403, 'Seul l’organisateur peut ouvrir des places.'),
    })
    const u = userEvent.setup()
    rendre('/matchs/m1')

    await u.click(await screen.findByRole('button', { name: 'Mon ami n’a pas de compte' }))
    await u.type(screen.getByLabelText('Surnom d’un ami'), 'Ilyas')
    await u.click(screen.getByRole('button', { name: 'Ajouter cet ami' }))
    expect(await screen.findByText('Le match est complet.')).toBeTruthy()

    await u.type(screen.getByLabelText('Places à ouvrir'), '1')
    await u.click(screen.getByRole('button', { name: 'Ouvrir des places' }))
    expect(await screen.findByText('Seul l’organisateur peut ouvrir des places.')).toBeTruthy()
  })
})

describe('menu sur téléphone', () => {
  it('le bouton « Menu » ouvre et ferme la navigation, et annonce son état', async () => {
    serveur({ 'GET /api/v1/matches': () => json([]) })
    const u = userEvent.setup()
    rendre('/mes-matchs')
    const menu = await screen.findByRole('button', { name: 'Menu' })
    const nav = screen.getByRole('navigation', { name: 'Navigation principale' })
    expect(menu.getAttribute('aria-expanded')).toBe('false')
    expect(menu.getAttribute('aria-controls')).toBe(nav.id)
    expect(nav.className).toMatch(/(^|\s)hidden(\s|$)/)
    await u.click(menu)
    expect(menu.getAttribute('aria-expanded')).toBe('true')
    expect(nav.className).not.toMatch(/(^|\s)hidden(\s|$)/)
    // choisir une page referme le menu
    await u.click(within(nav).getByRole('link', { name: 'Profil' }))
    expect(menu.getAttribute('aria-expanded')).toBe('false')
  })
})
