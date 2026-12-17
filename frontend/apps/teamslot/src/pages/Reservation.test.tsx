import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { cleanup, render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router-dom'
import App from '../App'
import { AuthProvider } from '@teamslot/ui/auth/AuthContext'
import { session } from '@teamslot/ui/auth/session'
import { oublierTerrains } from '../terrains/donnees'
import { navigateur } from '../matchs/paiementEnLigne'

/** SCRUM-153 : tests repris de apps/web (Reservation.test.tsx), plus le paiement juste après la réservation. */
const CHEMIN = '/terrains/t1/creneaux/s1'
const SUPPLEMENTS: Record<string, number> = { e1: 2000, e2: 1000 }
const MATCH = { id: 'm1', kind: 'FRIENDLY', status: 'PENDING_PAYMENT', slotId: 's1' }
const mad = (centimes: number) => ({ amount: centimes, currency: 'MAD' })
const json = (corps: unknown, status = 200) =>
  new Response(JSON.stringify(corps), { status, headers: { 'Content-Type': 'application/json' } })
const probleme = (type: string, status: number) =>
  new Response(JSON.stringify({ type: `https://teamslot.app/problems/${type}`, title: type, status }), {
    status,
    headers: { 'Content-Type': 'application/problem+json' },
  })

const terrain = (acceptsOnSitePayment: boolean) => ({
  id: 't1',
  name: 'Terrain A',
  latitude: 31.6,
  longitude: -8,
  pricePerHour: mad(15000),
  acceptsOnSitePayment,
  equipment: [
    { id: 'e1', name: 'Chasubles', extraPrice: mad(2000) },
    { id: 'e2', name: 'Ballon', extraPrice: mad(1000) },
  ],
})
const paiement = (status: string, mode: string) => ({
  id: 'p1',
  matchId: 'm1',
  payerId: 'u1',
  mode,
  totalAmount: mad(15000),
  status,
})

type Options = {
  surPlace?: boolean
  prix?: () => Response
  reservation?: () => Response | Promise<Response>
  paiement?: (mode: string) => Response
  checkout?: () => Response
}

function serveur(options: Options = {}) {
  const appels: { methode: string; url: URL }[] = []
  const corps: unknown[] = []
  vi.spyOn(globalThis, 'fetch').mockImplementation(async (entree) => {
    const requete = entree as Request
    const url = new URL(requete.url)
    appels.push({ methode: requete.method, url })
    if (url.pathname === '/api/v1/venues') {
      return json({ content: [terrain(options.surPlace ?? true)], page: 0, size: 50, totalElements: 1 })
    }
    if (url.pathname.endsWith('/price')) {
      if (options.prix) return options.prix()
      const supplement = url.searchParams.getAll('equipment').reduce((s, id) => s + (SUPPLEMENTS[id] ?? 0), 0)
      return json({ slotId: 's1', base: mad(15000), equipmentTotal: mad(supplement), total: mad(15000 + supplement) })
    }
    if (url.pathname === '/api/v1/matches' && requete.method === 'POST') {
      corps.push(await requete.clone().json())
      return options.reservation ? options.reservation() : json(MATCH, 201)
    }
    if (url.pathname === '/api/v1/payments/m1/checkout') {
      return options.checkout
        ? options.checkout()
        : json({ type: 'https://teamslot.app/problems/checkout-not-available', title: 'Stripe', status: 409 }, 409)
    }
    if (url.pathname.startsWith('/api/v1/payments/m1/')) {
      const mode = url.pathname.endsWith('/online') ? 'online' : 'on-site'
      if (options.paiement) return options.paiement(mode)
      return mode === 'online'
        ? json(paiement('COMPLETED', 'ONLINE'))
        : json(paiement('ON_SITE_ACCEPTED', 'ON_SITE'))
    }
    return json({}, 404)
  })
  return { appels, corps, posts: () => appels.filter((a) => a.methode === 'POST') }
}

function rendre() {
  return render(
    <MemoryRouter
      initialEntries={[{ pathname: CHEMIN, state: { start: '2026-10-20T18:00:00Z', end: '2026-10-20T19:00:00Z' } }]}
    >
      <AuthProvider>
        <App />
      </AuthProvider>
    </MemoryRouter>,
  )
}

const bouton = () => screen.getByRole('button', { name: 'Réserver ce créneau' })

beforeEach(() => {
  oublierTerrains()
  session.ouvrir({ accessToken: 'jeton', refreshToken: 'r1' })
})
afterEach(() => {
  cleanup()
  vi.restoreAllMocks()
  session.fermer()
})

describe('réservation', () => {
  it('affiche le terrain, l’heure et le prix calculé par le serveur', async () => {
    serveur()
    rendre()
    expect(await screen.findByText(/150,00\sMAD/)).toBeTruthy()
    expect(screen.getByText(/Terrain A/).textContent).toMatch(/Terrain A · \d\d:\d\d – \d\d:\d\d/)
  })

  it('recalcule le prix chez le serveur quand on coche un équipement', async () => {
    const { appels } = serveur()
    const u = userEvent.setup()
    rendre()
    await screen.findByText(/150,00\sMAD/)

    await u.click(screen.getByLabelText('Chasubles'))

    expect(await screen.findByText(/170,00\sMAD/)).toBeTruthy()
    // le billet détaille le prix du serveur : créneau + équipements = total
    const billet = screen.getByRole('complementary', { name: 'Ton billet' })
    expect(billet.textContent).toMatch(/Créneau d’une heure150\sMAD/)
    expect(billet.textContent).toMatch(/Équipements\+ 20\sMAD/)
    const dernier = appels.filter((a) => a.url.pathname.endsWith('/price')).at(-1)!
    expect(dernier.url.searchParams.get('slot')).toBe('s1')
    expect(dernier.url.searchParams.getAll('equipment')).toEqual(['e1'])
  })

  it('réserve : envoie le créneau et les équipements, jamais un montant', async () => {
    const { corps } = serveur()
    const u = userEvent.setup()
    rendre()
    await screen.findByText(/150,00\sMAD/)
    await u.click(screen.getByLabelText('Chasubles'))
    await screen.findByText(/170,00\sMAD/)

    await u.click(bouton())

    expect(await screen.findByRole('heading', { name: 'Ton match' })).toBeTruthy()
    expect(corps).toEqual([{ slotId: 's1', equipmentIds: ['e1'] }])
    expect(JSON.stringify(corps)).not.toMatch(/amount|price|total|prix/i)
    expect(screen.queryByRole('button', { name: 'Réserver ce créneau' })).toBeNull()
  })

  it('le bouton est désactivé pendant l’appel : une seule réservation part', async () => {
    let liberer: (r: Response) => void = () => {}
    const { posts } = serveur({ reservation: () => new Promise<Response>((r) => (liberer = r)) })
    const u = userEvent.setup()
    rendre()
    await screen.findByText(/150,00\sMAD/)

    await u.click(bouton())
    const enCours = screen.getByRole('button', { name: 'Réservation…' }) as HTMLButtonElement
    expect(enCours.disabled).toBe(true)
    await u.click(enCours)
    expect(posts()).toHaveLength(1)
    liberer(json(MATCH, 201))
    expect(await screen.findByRole('heading', { name: 'Ton match' })).toBeTruthy()
  })

  it.each([
    ['slot-already-reserved', "Ce créneau vient d'être réservé par quelqu'un d'autre : choisis-en un autre."],
    ['slot-already-started', 'Ce créneau a déjà commencé : choisis-en un autre.'],
  ])('409 %s : message précis, pas de match', async (type, message) => {
    serveur({ reservation: () => probleme(type, 409) })
    const u = userEvent.setup()
    rendre()
    await screen.findByText(/150,00\sMAD/)

    await u.click(bouton())

    expect((await screen.findByRole('alert')).textContent).toBe(message)
    expect(screen.queryByRole('heading', { name: 'Ton match' })).toBeNull()
  })

  it('réseau coupé pendant la réservation : message dédié', async () => {
    serveur({
      reservation: () => {
        throw new TypeError('Failed to fetch')
      },
    })
    const u = userEvent.setup()
    rendre()
    await screen.findByText(/150,00\sMAD/)
    await u.click(bouton())
    expect((await screen.findByRole('alert')).textContent).toMatch(/momentanément indisponible/)
  })

  it('prix impossible à calculer (réseau) : message et « Réessayer »', async () => {
    let premier = true
    serveur({
      prix: () => {
        if (premier) {
          premier = false
          throw new TypeError('Failed to fetch')
        }
        return json({ slotId: 's1', base: mad(15000), equipmentTotal: mad(0), total: mad(15000) })
      },
    })
    const u = userEvent.setup()
    rendre()
    expect((await screen.findByRole('alert')).textContent).toMatch(/Impossible de calculer le prix/)
    await u.click(screen.getByRole('button', { name: 'Réessayer' }))
    expect(await screen.findByText(/150,00\sMAD/)).toBeTruthy()
  })

  it('créneau introuvable (404) : message clair, réservation impossible', async () => {
    serveur({ prix: () => json({}, 404) })
    rendre()
    expect((await screen.findByRole('alert')).textContent).toBe("Ce créneau n'existe plus.")
    expect((bouton() as HTMLButtonElement).disabled).toBe(true)
  })
})

describe('paiement juste après la réservation', () => {
  async function reserver(options: Options = {}) {
    const outils = serveur(options)
    const u = userEvent.setup()
    rendre()
    await screen.findByText(/150,00\sMAD/)
    await u.click(bouton())
    await screen.findByRole('heading', { name: 'Ton match' })
    return { ...outils, u }
  }

  it('payer sur place : aucun corps envoyé, « à régler au terrain »', async () => {
    const { u, posts } = await reserver()
    await u.click(screen.getByRole('button', { name: 'Payer sur place' }))

    expect((await screen.findByRole('status')).textContent).toMatch(/Paiement sur place choisi/)
    const appel = posts().find((a) => a.url.pathname === '/api/v1/payments/m1/on-site')
    expect(appel).toBeTruthy()
    expect(screen.queryByRole('button', { name: 'Payer en ligne' })).toBeNull()
  })

  it('payer en ligne : le match est confirmé', async () => {
    const { u } = await reserver()
    await u.click(screen.getByRole('button', { name: 'Payer en ligne' }))
    expect((await screen.findByRole('status')).textContent).toMatch(/ton match est confirmé/)
  })

  it('Stripe configuré : redirection vers la page Stripe, sans paiement simulé', async () => {
    const aller = vi.spyOn(navigateur, 'aller').mockImplementation(() => {})
    const { u, posts } = await reserver({
      checkout: () => json({ checkoutUrl: 'https://checkout.stripe.com/c/pay/cs_test_1' }),
    })
    await u.click(screen.getByRole('button', { name: 'Payer en ligne' }))

    await waitFor(() => expect(aller).toHaveBeenCalledWith('https://checkout.stripe.com/c/pay/cs_test_1'))
    expect(posts().some((a) => a.url.pathname.endsWith('/online'))).toBe(false)
    expect(screen.getByRole('button', { name: 'Payer en ligne' }).hasAttribute('disabled')).toBe(true)
  })

  it('« BUT ! » quand le match est réglé : décoratif, caché aux lecteurs d’écran, retiré à la fin de l’animation', async () => {
    vi.stubGlobal('matchMedia', (requete: string) => ({ matches: false, media: requete }))
    const { u } = await reserver()
    expect(document.querySelector('[data-fete="but"]')).toBeNull()
    await u.click(screen.getByRole('button', { name: 'Payer en ligne' }))
    await screen.findByRole('status')
    const fete = document.querySelector('[data-fete="but"]') as HTMLElement
    expect(fete.getAttribute('aria-hidden')).toBe('true')
    // ne bloque aucun clic ; se retire seule (fin d'animation, ou au plus tard après 2 s)
    expect(fete.className).toMatch(/\bfete\b/)
    await waitFor(() => expect(document.querySelector('[data-fete="but"]')).toBeNull(), { timeout: 3000 })
    vi.unstubAllGlobals()
  })

  it('« réduire les animations » : pas de « BUT ! », seulement le message de confirmation', async () => {
    vi.stubGlobal('matchMedia', (requete: string) => ({ matches: requete.includes('reduce'), media: requete }))
    const { u } = await reserver()
    await u.click(screen.getByRole('button', { name: 'Payer en ligne' }))
    expect((await screen.findByRole('status')).textContent).toMatch(/ton match est confirmé/)
    expect(document.querySelector('[data-fete="but"]')).toBeNull()
    vi.unstubAllGlobals()
  })

  it('terrain qui refuse le paiement sur place : seule l’option en ligne existe', async () => {
    await reserver({ surPlace: false })
    expect(screen.getByRole('button', { name: 'Payer en ligne' })).toBeTruthy()
    expect(screen.queryByRole('button', { name: 'Payer sur place' })).toBeNull()
  })

  it('paiement pas encore créé (404) : message d’attente, on peut réessayer', async () => {
    let tentatives = 0
    const { u } = await reserver({
      paiement: () => (++tentatives === 1 ? json({}, 404) : json(paiement('ON_SITE_ACCEPTED', 'ON_SITE'))),
    })
    await u.click(screen.getByRole('button', { name: 'Payer sur place' }))
    expect(await screen.findByText(/Le paiement se prépare encore/)).toBeTruthy()

    await u.click(screen.getByRole('button', { name: 'Payer sur place' }))
    expect((await screen.findByRole('status')).textContent).toMatch(/Paiement sur place choisi/)
  })

  it('paiement refusé (409) : message du refus', async () => {
    const { u } = await reserver({ paiement: () => probleme('conflict', 409) })
    await u.click(screen.getByRole('button', { name: 'Payer en ligne' }))
    expect((await screen.findByRole('alert')).textContent).toMatch(/déjà réglé/)
  })
})
