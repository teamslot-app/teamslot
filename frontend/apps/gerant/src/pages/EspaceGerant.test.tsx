import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router-dom'
import App from '../App'
import { AuthProvider } from '@teamslot/ui/auth/AuthContext'
import { session } from '@teamslot/ui/auth/session'
import { aujourdhuiAuMaroc, heureLocale, heureLocaleVersUtc } from '../espace/heure'

const jeton = `en-tete.${btoa(JSON.stringify({ sub: 'g1', role: 'VENUE_MANAGER' }))}.signature`
const DOSSIER = '/api/v1/venue-applications/me'
const VENUE = 'v1'
const JOUR = '2030-06-10' // un jour futur : aucune heure n'est « passée »
/** Heure du Maroc ce jour-là, en UTC (sans supposer de décalage). */
const utc = (heure: number) => heureLocaleVersUtc(JOUR, heure)

const json = (corps: unknown, status = 200) =>
  new Response(JSON.stringify(corps), { status, headers: { 'Content-Type': 'application/json' } })
const probleme = (status: number, type: string) =>
  json({ type: `https://teamslot.app/problems/${type}`, title: type, status }, status)

const valide = {
  id: 'd1',
  status: 'VALIDE',
  venueId: VENUE,
  name: 'Five Guéliz',
  address: 'Rue Ibn Aïcha, Marrakech',
  pricePerHour: { amount: 30000, currency: 'MAD' },
  acceptsOnSitePayment: true,
  equipment: [{ name: 'Chasubles', extraPrice: { amount: 2000, currency: 'MAD' } }],
  photos: [{ id: 'p1', contentType: 'image/jpeg', sizeBytes: 1000, position: 0 }],
  createdAt: '2026-12-01T10:00:00Z',
  updatedAt: '2026-12-02T10:00:00Z',
}

type Appel = { cle: string; recherche: string; corps?: unknown }
type Route = (requete: Request) => Response | Promise<Response>

function serveur(routes: Record<string, Route>) {
  const appels: Appel[] = []
  vi.spyOn(globalThis, 'fetch').mockImplementation(async (entree) => {
    const requete = entree as Request
    const url = new URL(requete.url)
    const cle = `${requete.method} ${url.pathname}`
    const corps = requete.headers.get('Content-Type')?.includes('json') ? await requete.clone().json() : undefined
    appels.push({ cle, recherche: url.search, corps })
    const route = routes[cle]
    return route ? route(requete) : json({ status: 500 }, 500)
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

beforeEach(() => session.ouvrir({ accessToken: jeton, refreshToken: 'r' }))
afterEach(() => {
  cleanup()
  vi.restoreAllMocks()
  session.fermer()
})

describe('heures du terrain (fuseau Africa/Casablanca)', () => {
  // Dates passées seulement : leur décalage est fixé dans la base des fuseaux. Pour l'avenir, le navigateur
  // applique les règles qu'il connaît, d'où les tests des pages qui calculent l'attendu avec heureLocaleVersUtc.
  it('20 h au Maroc en décembre 2025 (UTC+1) part à 19 h UTC', () => {
    expect(heureLocaleVersUtc('2025-12-08', 20)).toBe('2025-12-08T19:00:00.000Z')
    expect(heureLocale('2025-12-08T19:00:00Z')).toBe('20:00')
  })

  it('pendant le ramadan le Maroc passe à UTC+0 : on ne code jamais « +1 » en dur', () => {
    expect(heureLocaleVersUtc('2026-03-01', 20)).toBe('2026-03-01T20:00:00.000Z')
  })

  it('aller-retour heure du Maroc → UTC → heure du Maroc, à toute date', () => {
    for (const jour of ['2025-12-08', '2026-03-01', '2026-06-10', '2030-06-10'])
      for (const h of [8, 20, 23]) expect(heureLocale(heureLocaleVersUtc(jour, h))).toBe(`${String(h).padStart(2, '0')}:00`)
  })

  it('« aujourd’hui » est le jour du Maroc, pas celui d’UTC', () => {
    expect(aujourdhuiAuMaroc(new Date('2025-12-07T23:30:00Z'))).toBe('2025-12-08')
  })
})

describe('espace gérant (SCRUM-141)', () => {
  it('Mon terrain : les informations du dossier validé', async () => {
    serveur({ [`GET ${DOSSIER}`]: () => json(valide) })
    rendre('/mon-terrain')
    expect(await screen.findByText('Five Guéliz')).toBeTruthy()
    expect(screen.getByText('300 MAD')).toBeTruthy()
    expect(screen.getByText('Chasubles (+20 MAD)')).toBeTruthy()
    expect(screen.getByRole('heading', { level: 1, name: 'Mon terrain' })).toBeTruthy()
    expect(screen.getByText('MAD l’heure').previousElementSibling?.textContent).toBe('300')
    expect(screen.getByRole('link', { name: 'Créneaux' })).toBeTruthy()
  })

  it('jeton gérant mais dossier pas validé : aucun terrain à gérer, aucun autre appel', async () => {
    const appels = serveur({ [`GET ${DOSSIER}`]: () => json({ ...valide, status: 'EN_ATTENTE', venueId: undefined }) })
    rendre('/creneaux')
    expect(await screen.findByText(/Aucun terrain validé/)).toBeTruthy()
    expect(appels.map((a) => a.cle)).toEqual([`GET ${DOSSIER}`])
  })

  it('Créneaux : les heures déjà publiées sont grisées, les heures choisies partent en UTC', async () => {
    const appels = serveur({
      [`GET ${DOSSIER}`]: () => json(valide),
      [`GET /api/v1/venues/${VENUE}/slots`]: () =>
        json([{ id: 's1', start: utc(20), end: utc(21), available: true }]),
      [`POST /api/v1/venues/${VENUE}/slots`]: async (r) =>
        json(
          ((await r.json()) as { starts: string[] }).starts.map((s, i) => ({ id: `n${i}`, start: s, end: s, available: true })),
          201,
        ),
    })
    const u = userEvent.setup()
    rendre('/creneaux')

    fireEvent.change(await screen.findByLabelText('Jour'), { target: { value: JOUR } })
    expect(await screen.findByText('20:00 – 21:00 · libre')).toBeTruthy()
    expect((screen.getByLabelText('20:00') as HTMLInputElement).disabled).toBe(true)

    await u.click(screen.getByLabelText('21:00'))
    await u.click(screen.getByLabelText('18:00'))
    await u.click(screen.getByRole('button', { name: 'Publier 2 créneaux' }))

    expect(await screen.findByText('2 créneaux publiés.')).toBeTruthy()
    expect(appels.find((a) => a.cle.startsWith('POST'))?.corps).toEqual({
      starts: [utc(18), utc(21)],
    })
    expect(appels.filter((a) => a.cle === `GET /api/v1/venues/${VENUE}/slots`).at(-1)?.recherche).toBe(`?date=${JOUR}`)
  })

  it('Créneaux : chevauchement (409) et terrain d’un autre gérant (403) sont expliqués', async () => {
    let reponse = probleme(409, 'slot-overlap')
    serveur({
      [`GET ${DOSSIER}`]: () => json(valide),
      [`GET /api/v1/venues/${VENUE}/slots`]: () => json([]),
      [`POST /api/v1/venues/${VENUE}/slots`]: () => reponse,
    })
    const u = userEvent.setup()
    rendre('/creneaux')
    fireEvent.change(await screen.findByLabelText('Jour'), { target: { value: JOUR } })
    await u.click(await screen.findByLabelText('10:00'))

    await u.click(screen.getByRole('button', { name: 'Publier le créneau' }))
    expect((await screen.findByRole('alert')).textContent).toMatch(/chevauche un créneau déjà publié/)

    reponse = probleme(403, 'forbidden')
    await u.click(screen.getByRole('button', { name: 'Publier le créneau' }))
    expect((await screen.findByRole('alert')).textContent).toMatch(/Ce n’est pas ton terrain/)
  })

  it('Réservations : encaissement après confirmation, sans envoi si on annule', async () => {
    const appels = serveur({
      [`GET ${DOSSIER}`]: () => json(valide),
      [`GET /api/v1/venues/${VENUE}/reservations`]: () =>
        json([
          { slotId: 's1', matchId: 'm1', startsAt: utc(20), endsAt: utc(21), status: 'RESERVED' },
          { slotId: 's2', matchId: 'm2', startsAt: utc(11), endsAt: utc(12), status: 'RELEASED' },
        ]),
      'POST /api/v1/payments/m1/collected': () =>
        json({ id: 'pay1', matchId: 'm1', payerId: 'j1', mode: 'ON_SITE', totalAmount: { amount: 30000, currency: 'MAD' }, status: 'COLLECTED' }),
    })
    const u = userEvent.setup()
    rendre('/reservations')
    fireEvent.change(await screen.findByLabelText('Jour'), { target: { value: JOUR } })

    expect(await screen.findByText('20:00 – 21:00')).toBeTruthy()
    expect(screen.queryByText('11:00 – 12:00')).toBeNull() // créneau libéré : pas affiché

    await u.click(screen.getByRole('button', { name: 'Le groupe a payé sur place' }))
    await u.click(screen.getByRole('button', { name: 'Annuler' }))
    expect(appels.some((a) => a.cle.includes('/collected'))).toBe(false)

    await u.click(screen.getByRole('button', { name: 'Le groupe a payé sur place' }))
    const groupe = screen.getByRole('group', { name: /Confirmer l’encaissement de 20:00/ })
    await u.click(within(groupe).getByRole('button', { name: 'Oui, confirmer l’encaissement' }))

    expect(await screen.findByText('Encaissement confirmé.')).toBeTruthy()
    expect(appels.filter((a) => a.cle === 'POST /api/v1/payments/m1/collected')).toHaveLength(1)
  })

  it('Réservations : « BUT ! » quand l’encaissement est confirmé, pas si on réduit les animations', async () => {
    const routes = {
      [`GET ${DOSSIER}`]: () => json(valide),
      [`GET /api/v1/venues/${VENUE}/reservations`]: () =>
        json([{ slotId: 's1', matchId: 'm1', startsAt: utc(20), endsAt: utc(21), status: 'RESERVED' }]),
      'POST /api/v1/payments/m1/collected': () =>
        json({ id: 'pay1', matchId: 'm1', payerId: 'j1', mode: 'ON_SITE', totalAmount: { amount: 30000, currency: 'MAD' }, status: 'COLLECTED' }),
    }
    const u = userEvent.setup()
    for (const reduire of [false, true]) {
      vi.stubGlobal('matchMedia', (requete: string) => ({ matches: reduire && requete.includes('reduce') }))
      serveur(routes)
      const { container } = rendre('/reservations')
      fireEvent.change(await screen.findByLabelText('Jour'), { target: { value: JOUR } })
      await u.click(await screen.findByRole('button', { name: 'Le groupe a payé sur place' }))
      await u.click(screen.getByRole('button', { name: 'Oui, confirmer l’encaissement' }))
      expect(await screen.findByText('Encaissement confirmé.')).toBeTruthy()
      expect(screen.getByText('Encaissé sur place')).toBeTruthy()
      expect(container.querySelector('[data-fete="but"]') !== null).toBe(!reduire)
      cleanup()
      vi.restoreAllMocks()
      vi.unstubAllGlobals()
    }
  })

  it('choix du jour : les 7 prochains jours en un clic, le jour choisi est signalé', async () => {
    const appels = serveur({
      [`GET ${DOSSIER}`]: () => json(valide),
      [`GET /api/v1/venues/${VENUE}/reservations`]: () => json([]),
    })
    const u = userEvent.setup()
    rendre('/reservations')
    const bandeau = await screen.findByRole('region', { name: 'Jour des réservations' })
    const jours = within(bandeau).getAllByRole('button')
    expect(jours).toHaveLength(7)
    expect(jours[0].getAttribute('aria-pressed')).toBe('true')

    await u.click(jours[2])
    expect(jours[2].getAttribute('aria-pressed')).toBe('true')
    const attendu = (screen.getByLabelText('Jour') as HTMLInputElement).value
    expect(attendu).not.toBe(aujourdhuiAuMaroc())
    await screen.findByText('Aucune réservation ce jour-là.')
    expect(appels.filter((a) => a.cle.endsWith('/reservations')).at(-1)?.recherche).toBe(`?date=${attendu}`)
  })

  it('Réservations : rien à encaisser (409) et pas mon terrain (403)', async () => {
    let reponse = probleme(409, 'payment-not-on-site-accepted')
    serveur({
      [`GET ${DOSSIER}`]: () => json(valide),
      [`GET /api/v1/venues/${VENUE}/reservations`]: () =>
        json([{ slotId: 's1', matchId: 'm1', startsAt: utc(20), endsAt: utc(21), status: 'RESERVED' }]),
      'POST /api/v1/payments/m1/collected': () => reponse,
    })
    const u = userEvent.setup()
    rendre('/reservations')
    fireEvent.change(await screen.findByLabelText('Jour'), { target: { value: JOUR } })

    await u.click(await screen.findByRole('button', { name: 'Le groupe a payé sur place' }))
    await u.click(screen.getByRole('button', { name: 'Oui, confirmer l’encaissement' }))
    expect((await screen.findByRole('alert')).textContent).toMatch(/Rien à encaisser/)

    cleanup()
    reponse = probleme(403, 'not-venue-manager')
    rendre('/reservations')
    fireEvent.change(await screen.findByLabelText('Jour'), { target: { value: JOUR } })
    await u.click(await screen.findByRole('button', { name: 'Le groupe a payé sur place' }))
    await u.click(screen.getByRole('button', { name: 'Oui, confirmer l’encaissement' }))
    expect((await screen.findByRole('alert')).textContent).toMatch(/Ce n’est pas ton terrain/)
  })

  it('Réservations d’un terrain qui n’est pas le mien (403) : message clair, aucune donnée', async () => {
    serveur({
      [`GET ${DOSSIER}`]: () => json(valide),
      [`GET /api/v1/venues/${VENUE}/reservations`]: () => probleme(403, 'forbidden'),
    })
    rendre('/reservations')
    expect((await screen.findByRole('alert')).textContent).toMatch(/Ce n’est pas ton terrain/)
  })
})
