import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router-dom'
import App from '../App'
import { AuthProvider } from '@teamslot/ui/auth/AuthContext'
import { session } from '@teamslot/ui/auth/session'
import { oublierTerrains } from '../terrains/donnees'

/** SCRUM-153 : tests repris de apps/web (Creneaux.test.tsx), adaptés à la plateforme joueur. */
const terrain = (id: string, name: string, acceptsOnSitePayment = true) => ({
  id,
  name,
  latitude: 31.6,
  longitude: -8,
  pricePerHour: { amount: 15000, currency: 'MAD' },
  acceptsOnSitePayment,
  equipment: [{ id: 'e1', name: 'Chasubles', extraPrice: { amount: 2000, currency: 'MAD' } }],
})
const PAGE = { content: [terrain('t1', 'Terrain A'), terrain('t2', 'Terrain B', false)], page: 0, size: 50, totalElements: 2 }
const CRENEAUX = [
  { id: 's1', start: '2026-10-20T18:00:00Z', end: '2026-10-20T19:00:00Z', available: true, price: { amount: 15000, currency: 'MAD' } },
  { id: 's2', start: '2026-10-20T19:00:00Z', end: '2026-10-20T20:00:00Z', available: false, price: { amount: 15000, currency: 'MAD' } },
]

const json = (corps: unknown, status = 200) =>
  new Response(JSON.stringify(corps), { status, headers: { 'Content-Type': 'application/json' } })
const urlDe = (entree: RequestInfo | URL) => (entree instanceof Request ? entree.url : String(entree))

/** Faux serveur : la liste des terrains et les créneaux. */
function serveur(urls: string[] = []) {
  return vi.spyOn(globalThis, 'fetch').mockImplementation(async (entree) => {
    const url = urlDe(entree)
    urls.push(url)
    return url.includes('/slots') ? json(CRENEAUX) : json(PAGE)
  })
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

beforeEach(() => {
  oublierTerrains()
  session.ouvrir({ accessToken: 'jeton', refreshToken: 'r1' })
})
afterEach(() => {
  cleanup()
  vi.restoreAllMocks()
  session.fermer()
})

describe('terrains', () => {
  it("plus de page « Bientôt disponible » : la liste vient de l'API, un lien par terrain", async () => {
    const urls: string[] = []
    serveur(urls)
    rendre('/terrains')

    expect(await screen.findByRole('link', { name: /Terrain A/ })).toBeTruthy()
    const liens = screen.getAllByRole('link').filter((l) => l.getAttribute('href')?.startsWith('/terrains/'))
    expect(liens.map((l) => l.getAttribute('href'))).toEqual(['/terrains/t1', '/terrains/t2'])
    expect(screen.getAllByText(/150,00\sMAD \/ heure/)).toHaveLength(2)
    expect(screen.queryByText(/prochaine étape/)).toBeNull()
    expect(urls.some((u) => u.includes('/api/v1/venues?size=50'))).toBe(true)
  })

  it('tableau des terrains : numéro, chiffres clés, équipements, paiement sur place et annulation visibles', async () => {
    const page = {
      ...PAGE,
      content: [{ ...terrain('t1', 'Terrain A'), cancellationPolicy: { freeCancellationHours: 24 } }, terrain('t2', 'Terrain B', false)],
    }
    vi.spyOn(globalThis, 'fetch').mockImplementation(async () => json(page))
    rendre('/terrains')

    const premier = await screen.findByRole('link', { name: /Terrain A/ })
    expect(premier.textContent).toMatch(/^01/)
    expect(premier.textContent).toMatch(/Paiement sur place/)
    expect(premier.textContent).toMatch(/Annulation gratuite jusqu’à 24 h avant/)
    expect(premier.textContent).toMatch(/Chasubles/)
    const second = screen.getByRole('link', { name: /Terrain B/ })
    expect(second.textContent).not.toMatch(/Paiement sur place/)
    expect(second.textContent).not.toMatch(/Annulation gratuite/)
    // chiffres clés : 2 terrains, prix le plus bas, 1 avec paiement sur place
    expect(screen.getByText('à partir de, par heure').previousElementSibling?.textContent).toBe('150 MAD')
    expect(screen.getByText('avec paiement sur place').previousElementSibling?.textContent).toBe('1')
  })

  it('erreur réseau : message clair et bouton « Réessayer » qui relance la demande', async () => {
    let appels = 0
    vi.spyOn(globalThis, 'fetch').mockImplementation(async () => {
      appels++
      if (appels === 1) throw new TypeError('Failed to fetch')
      return json(PAGE)
    })
    const u = userEvent.setup()
    rendre('/terrains')

    expect((await screen.findByRole('alert')).textContent).toMatch(/Impossible de charger les terrains/)
    await u.click(screen.getByRole('button', { name: 'Réessayer' }))
    expect(await screen.findByRole('link', { name: /Terrain A/ })).toBeTruthy()
  })

  it('aucun terrain publié : message, pas de liste', async () => {
    vi.spyOn(globalThis, 'fetch').mockImplementation(async () => json({ ...PAGE, content: [], totalElements: 0 }))
    rendre('/terrains')
    expect(await screen.findByText('Aucun terrain publié pour le moment.')).toBeTruthy()
  })
})

describe('créneaux', () => {
  it('affiche les créneaux libres et pris, avec le prix du serveur en MAD', async () => {
    serveur()
    rendre('/terrains/t1')

    expect(await screen.findByRole('heading', { name: 'Terrain A' })).toBeTruthy()
    expect(await screen.findAllByText(/150,00\sMAD/)).toHaveLength(2)
    // un lien par créneau libre, nommé avec ses heures pour les lecteurs d'écran
    const reserver = screen.getAllByRole('link', { name: /^Réserver \d\d:\d\d – \d\d:\d\d$/ })
    expect(reserver).toHaveLength(1)
    expect(reserver[0].getAttribute('href')).toBe('/terrains/t1/creneaux/s1')
    expect(screen.getByText('Indisponible')).toBeTruthy()
  })

  it('demande les créneaux de la date choisie', async () => {
    const urls: string[] = []
    serveur(urls)
    rendre('/terrains/t1')
    await screen.findAllByText(/150,00\sMAD/)

    fireEvent.change(screen.getByLabelText('Date'), { target: { value: '2026-12-20' } })

    await waitFor(() =>
      expect(urls.some((u) => u.includes('/api/v1/venues/t1/slots') && u.includes('date=2026-12-20'))).toBe(true),
    )
  })

  it('bandeau des 7 prochains jours : le jour choisi est marqué et ses créneaux sont demandés', async () => {
    const urls: string[] = []
    serveur(urls)
    const u = userEvent.setup()
    rendre('/terrains/t1')
    await screen.findAllByText(/150,00\sMAD/)

    const jours = screen.getAllByRole('button', { pressed: false })
    expect(screen.getAllByRole('button', { pressed: true })).toHaveLength(1)
    expect(jours.length).toBeGreaterThanOrEqual(6)
    await u.click(jours[jours.length - 1])
    const date = (screen.getByLabelText('Date') as HTMLInputElement).value
    expect(screen.getAllByRole('button', { pressed: true })).toHaveLength(1)
    await waitFor(() => expect(urls.some((x) => x.includes('/slots') && x.includes(`date=${date}`))).toBe(true))
  })

  it('page rechargée : le terrain est relu dans la liste du serveur', async () => {
    const urls: string[] = []
    serveur(urls)
    rendre('/terrains/t2')
    expect(await screen.findByRole('heading', { name: 'Terrain B' })).toBeTruthy()
    expect(urls.some((u) => u.includes('/api/v1/venues?size=50'))).toBe(true)
  })

  it('erreur du serveur sur les créneaux : message et « Réessayer »', async () => {
    vi.spyOn(globalThis, 'fetch').mockImplementation(async (entree) =>
      urlDe(entree).includes('/slots') ? json({ title: 'panne' }, 500) : json(PAGE),
    )
    rendre('/terrains/t1')
    expect((await screen.findByRole('alert')).textContent).toMatch(/Impossible de charger les créneaux/)
    expect(screen.getByRole('button', { name: 'Réessayer' })).toBeTruthy()
  })

  it('terrain inconnu : retour à la liste des terrains', async () => {
    serveur()
    rendre('/terrains/inconnu')
    expect(await screen.findByRole('heading', { name: 'Terrains' })).toBeTruthy()
  })
})
