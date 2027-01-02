import { createApi } from '@teamslot/shared'
import { fireEvent, render, screen } from '@testing-library/react-native'
import { router } from 'expo-router'
import { Linking } from 'react-native'

import Terrains from '../app/(connecte)/terrains/index'
import Creneaux from '../app/(connecte)/terrains/[venueId]/index'
import Reservation from '../app/(connecte)/terrains/[venueId]/[slotId]'
import { formatChiffre, formatHeure, joursSuivants } from '../src/format'
import { oublierTerrains } from '../src/terrains/donnees'
import {
  messagePaiement,
  messageReservation,
  payerMatch,
  reserverCreneau,
} from '../src/terrains/reservation'

let mockParametres: Record<string, string> = {}
jest.mock('expo-router', () => ({
  router: { push: jest.fn(), back: jest.fn(), dismissTo: jest.fn() },
  Redirect: () => null,
  useLocalSearchParams: () => mockParametres,
}))
jest.mock('../src/ui/FeteBut', () => ({
  FeteBut: () => null,
  animationsPermises: async () => false,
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
    return json({ type: 'https://teamslot.ma/problems/introuvable' }, 404)
  },
})
jest.mock('../src/api', () => ({ api: () => mockFaux }))

const MAD = (amount: number) => ({ amount, currency: 'MAD' })
const VENUE = {
  id: 'v1',
  name: 'Terrain Atlas',
  pricePerHour: MAD(15000),
  acceptsOnSitePayment: true,
  equipment: [{ id: 'e1', name: 'Chasubles', extraPrice: MAD(2000) }],
  cancellationPolicy: { freeCancellationHours: 24 },
}
const terrainsOk: Route = (url) =>
  url.pathname === '/api/v1/venues' ? json({ content: [VENUE], totalElements: 1 }) : null

// heure affichée à Marrakech, quel que soit le décalage du moment
const heures = (h: string) => {
  const d = `2026-12-17T${h}:00:00Z`
  const f = `2026-12-17T${Number(h) + 1}:00:00Z`
  return `${formatHeure(d)} – ${formatHeure(f)}`
}

beforeEach(() => {
  jest.clearAllMocks()
  oublierTerrains()
  routes = []
  requetes.length = 0
  mockParametres = {}
})

describe('règles reprises du web', () => {
  it('409 : créneau déjà commencé ou déjà pris', () => {
    expect(
      messageReservation(409, { type: 'https://teamslot.ma/problems/slot-already-started' }),
    ).toBe('Ce créneau a déjà commencé : choisis-en un autre.')
    expect(
      messageReservation(409, { type: 'https://teamslot.ma/problems/slot-already-reserved' }),
    ).toBe("Ce créneau vient d'être réservé par quelqu'un d'autre : choisis-en un autre.")
    expect(messageReservation(500, null)).toMatch(/indisponible/)
    expect(messagePaiement(403)).toBe("Seul l'organisateur du match peut le régler.")
  })

  it('montants et jours', () => {
    expect(formatChiffre(MAD(12000))).toBe('120')
    expect(formatChiffre(MAD(12050))).toBe('120,50')
    const jours = joursSuivants('2026-12-31', 2)
    expect(jours.map((j) => j.date)).toEqual(['2026-12-31', '2027-01-01'])
  })

  it('réservation : aucun montant envoyé, seulement le créneau et les équipements', async () => {
    routes = [(url) => (url.pathname === '/api/v1/matches' ? json({ id: 'm1' }, 201) : null)]

    expect(await reserverCreneau('s1', ['e1'])).toEqual({ type: 'ok', matchId: 'm1' })
    expect(await requetes[0].json()).toEqual({ slotId: 's1', equipmentIds: ['e1'] })
  })

  it('paiement pas encore créé (404) : « pas prêt »', async () => {
    expect(await payerMatch('m1', 'online')).toEqual({ type: 'pas-pret' })
  })

  it('en ligne sans clé Stripe sur le serveur : paiement simulé', async () => {
    routes = [
      (url) =>
        url.pathname === '/api/v1/payments/m1/checkout'
          ? json({ type: 'https://teamslot.ma/problems/checkout-not-available' }, 409)
          : null,
      (url) =>
        url.pathname === '/api/v1/payments/m1/online'
          ? json({ id: 'p1', status: 'COMPLETED' })
          : null,
    ]
    expect(await payerMatch('m1', 'online')).toEqual({ type: 'ok' })
  })
})

describe('écrans terrains, créneaux et réservation', () => {
  it('terrains : liste, puis appui vers les créneaux', async () => {
    routes = [terrainsOk]
    await render(<Terrains />)

    const rangee = await screen.findByRole('button', { name: /Terrain Atlas/ })
    expect(screen.getByText('✓ Paiement sur place')).toBeOnTheScreen()
    await fireEvent.press(rangee)

    expect(router.push).toHaveBeenCalledWith('/terrains/v1')
  })

  it('terrains : recherche locale puis retour à la liste', async () => {
    routes = [terrainsOk]
    await render(<Terrains />)
    expect(await screen.findByRole('button', { name: /Terrain Atlas/ })).toBeOnTheScreen()
    await fireEvent.changeText(screen.getByLabelText('Rechercher un terrain'), 'inconnu')
    expect(screen.queryByRole('button', { name: /Terrain Atlas/ })).toBeNull()
    expect(screen.getByText('Aucun terrain ne correspond à ta recherche.')).toBeOnTheScreen()
    await fireEvent.changeText(screen.getByLabelText('Rechercher un terrain'), 'atlas')
    expect(screen.getByRole('button', { name: /Terrain Atlas/ })).toBeOnTheScreen()
  })
  it('terrains : erreur réseau puis Réessayer', async () => {
    routes = [() => json({}, 503)]
    await render(<Terrains />)

    expect(await screen.findByRole('alert')).toHaveTextContent(/Impossible de charger les terrains/)
    routes = [terrainsOk]
    await fireEvent.press(screen.getByRole('link', { name: 'Réessayer' }))

    expect(await screen.findByRole('button', { name: /Terrain Atlas/ })).toBeOnTheScreen()
  })

  it('créneaux : libre réservable, pris marqué indisponible', async () => {
    mockParametres = { venueId: 'v1' }
    routes = [
      terrainsOk,
      (url) =>
        url.pathname === '/api/v1/venues/v1/slots'
          ? json([
              {
                id: 's1',
                start: '2026-12-17T17:00:00Z',
                end: '2026-12-17T18:00:00Z',
                available: true,
              },
              {
                id: 's2',
                start: '2026-12-17T18:00:00Z',
                end: '2026-12-17T19:00:00Z',
                available: false,
              },
            ])
          : null,
    ]
    await render(<Creneaux />)

    const libre = await screen.findByRole('button', { name: `Réserver ${heures('17')}` })
    expect(screen.getByLabelText(`${heures('18')}, indisponible`)).toBeOnTheScreen()
    await fireEvent.press(libre)

    expect(router.push).toHaveBeenCalledWith(
      expect.objectContaining({ params: expect.objectContaining({ slotId: 's1' }) }),
    )
  })

  it('réservation : prix du serveur, réserver, puis payer sur place', async () => {
    mockParametres = {
      venueId: 'v1',
      slotId: 's1',
      debut: '2026-12-17T17:00:00Z',
      fin: '2026-12-17T18:00:00Z',
    }
    routes = [
      terrainsOk,
      (url) =>
        url.pathname === '/api/v1/venues/v1/price'
          ? json({ total: MAD(15000), equipmentTotal: MAD(0) })
          : null,
      (url) => (url.pathname === '/api/v1/matches' ? json({ id: 'm1' }, 201) : null),
      (url) =>
        url.pathname === '/api/v1/payments/m1/on-site'
          ? json({ id: 'p1', status: 'PENDING' })
          : null,
    ]
    await render(<Reservation />)

    await fireEvent.press(await screen.findByRole('button', { name: 'Réserver ce créneau' }))
    expect(
      await screen.findByText('Créneau réservé : match créé, en attente de paiement.'),
    ).toBeOnTheScreen()

    await fireEvent.press(screen.getByRole('button', { name: 'Payer sur place' }))
    expect(await screen.findByText(/Paiement sur place choisi/)).toBeOnTheScreen()
  })

  it('réservation : payer en ligne ouvre Stripe, puis la page du match', async () => {
    const ouvrir = jest.spyOn(Linking, 'openURL').mockResolvedValue(undefined)
    mockParametres = { venueId: 'v1', slotId: 's1' }
    routes = [
      terrainsOk,
      (url) =>
        url.pathname === '/api/v1/venues/v1/price'
          ? json({ total: MAD(15000), equipmentTotal: MAD(0) })
          : null,
      (url) => (url.pathname === '/api/v1/matches' ? json({ id: 'm1' }, 201) : null),
      (url) =>
        url.pathname === '/api/v1/payments/m1/checkout'
          ? json({ checkoutUrl: 'https://checkout.stripe.com/c/pay/cs_test_1' })
          : null,
    ]
    await render(<Reservation />)

    await fireEvent.press(await screen.findByRole('button', { name: 'Réserver ce créneau' }))
    await fireEvent.press(await screen.findByRole('button', { name: 'Payer en ligne' }))

    expect(ouvrir).toHaveBeenCalledWith('https://checkout.stripe.com/c/pay/cs_test_1')
    expect(router.push).toHaveBeenCalledWith({
      pathname: '/matchs/[matchId]',
      params: { matchId: 'm1', paiement: 'stripe' },
    })
    expect(requetes.some((r) => r.url.endsWith('/online'))).toBe(false)
    // Rien n'est réglé tant que le serveur ne l'a pas confirmé.
    expect(screen.queryByText(/Paiement effectué/)).toBeNull()
  })

  it('réservation : créneau pris entre-temps (409)', async () => {
    mockParametres = { venueId: 'v1', slotId: 's1' }
    routes = [
      terrainsOk,
      (url) =>
        url.pathname === '/api/v1/venues/v1/price'
          ? json({ total: MAD(15000), equipmentTotal: MAD(0) })
          : null,
      (url) =>
        url.pathname === '/api/v1/matches'
          ? json({ type: 'https://teamslot.ma/problems/slot-already-reserved' }, 409)
          : null,
    ]
    await render(<Reservation />)

    await fireEvent.press(await screen.findByRole('button', { name: 'Réserver ce créneau' }))

    expect(await screen.findByRole('alert')).toHaveTextContent(/vient d'être réservé/)
  })
})
