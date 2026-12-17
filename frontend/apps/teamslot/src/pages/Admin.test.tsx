import { afterEach, describe, expect, it, vi } from 'vitest'
import { cleanup, render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router-dom'
import App from '../App'
import { AuthProvider } from '@teamslot/ui/auth/AuthContext'
import { roleDuJeton } from '../auth/role'
import { session } from '@teamslot/ui/auth/session'

/** SCRUM-162 : page administrateur (routes de SCRUM-137), même faux serveur que Terrains.test.tsx. */

/** Un faux JWT : seule la charge est lue côté front (le serveur vérifie la signature). */
const base64url = (objet: unknown) => btoa(JSON.stringify(objet)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '')
const jeton = (role: string) => `${base64url({ alg: 'RS256' })}.${base64url({ sub: 'u1', role })}.signature`

const resume = (id: string, name: string, status = 'EN_ATTENTE') => ({
  id,
  ownerId: `proprio-${id}`,
  status,
  name,
  address: '12 rue des Sports, Casablanca',
  submittedAt: '2026-12-15T10:00:00Z',
})
const LISTE = {
  content: [resume('d1', 'Terrain Hay Hassani'), resume('d2', 'Terrain Maarif'), resume('d3', 'Ancien dossier', 'VALIDE')],
  page: 0,
  size: 50,
  totalElements: 3,
}
const DOSSIER = {
  ownerId: 'proprio-d1',
  application: {
    id: 'd1',
    status: 'EN_ATTENTE',
    name: 'Terrain Hay Hassani',
    description: 'Gazon synthétique, éclairage de nuit.',
    address: '12 rue des Sports, Casablanca',
    pricePerHour: { amount: 30000, currency: 'MAD' },
    acceptsOnSitePayment: true,
    equipment: [{ name: 'Chasubles', extraPrice: { amount: 2000, currency: 'MAD' } }],
    photos: [{ id: 'p1', contentType: 'image/jpeg', sizeBytes: 200000, position: 0 }],
    patente: { contentType: 'application/pdf', sizeBytes: 1258291, uploadedAt: '2026-12-15T09:00:00Z' },
    submittedAt: '2026-12-15T10:00:00Z',
    createdAt: '2026-12-15T09:00:00Z',
    updatedAt: '2026-12-15T10:00:00Z',
  },
  photoLinks: [{ photoId: 'p1', url: 'https://stockage.test/photo-1', expiresAt: '2026-12-16T22:05:00Z' }],
  patenteLink: { url: 'https://stockage.test/patente', expiresAt: '2026-12-16T22:05:00Z' },
}

const json = (corps: unknown, status = 200) =>
  new Response(JSON.stringify(corps), { status, headers: { 'Content-Type': 'application/json' } })
const probleme = (status: number) =>
  new Response(JSON.stringify({ status, title: 'Erreur' }), { status, headers: { 'Content-Type': 'application/problem+json' } })

type Appel = { methode: string; url: string; corps: string | null }

/** Faux serveur : la liste, un dossier, la décision (réponse choisie par test), et rien pour le reste (cloche). */
function serveur({ liste = json(LISTE), decision = new Response(null, { status: 200 }) } = {}) {
  const appels: Appel[] = []
  vi.spyOn(globalThis, 'fetch').mockImplementation(async (entree) => {
    const requete = entree as Request
    const url = requete.url
    appels.push({ methode: requete.method, url, corps: requete.method === 'POST' ? await requete.clone().text() : null })
    if (url.includes('/approve') || url.includes('/reject')) return decision.clone()
    if (url.includes('/api/v1/admin/venue-applications/d1')) return json(DOSSIER)
    if (url.includes('/api/v1/admin/venue-applications')) return liste.clone()
    return json([])
  })
  return appels
}

function rendre(chemin: string, role = 'ADMIN') {
  session.ouvrir({ accessToken: jeton(role), refreshToken: 'r1' })
  return render(
    <MemoryRouter initialEntries={[chemin]}>
      <AuthProvider>
        <App />
      </AuthProvider>
    </MemoryRouter>,
  )
}

afterEach(() => {
  cleanup()
  vi.restoreAllMocks()
  session.fermer()
})

describe('rôle lu dans le jeton (affichage seulement)', () => {
  it('lit le rôle ADMIN et refuse un jeton mal formé', () => {
    expect(roleDuJeton(jeton('ADMIN'))).toBe('ADMIN')
    expect(roleDuJeton(jeton('PLAYER'))).toBe('PLAYER')
    expect(roleDuJeton('pas-un-jwt')).toBeNull()
    expect(roleDuJeton(null)).toBeNull()
  })
})

describe('navigation', () => {
  it('un administrateur voit le lien « Administration »', async () => {
    serveur()
    rendre('/terrains')
    expect((await screen.findByRole('link', { name: 'Administration' })).getAttribute('href')).toBe('/admin')
  })

  it('un joueur ne voit pas le lien, et /admin lui répond « réservé aux administrateurs »', async () => {
    serveur({ liste: probleme(403) })
    rendre('/admin', 'PLAYER')
    expect(await screen.findByText('Cette page est réservée aux administrateurs.')).toBeTruthy()
    expect(screen.queryByRole('link', { name: 'Administration' })).toBeNull()
  })
})

describe('liste des dossiers', () => {
  it('affiche seulement les dossiers en attente, chacun menant à sa page', async () => {
    serveur()
    rendre('/admin')
    const lien = await screen.findByRole('link', { name: /Terrain Hay Hassani/ })
    expect(lien.getAttribute('href')).toBe('/admin/dossiers/d1')
    expect(screen.getByRole('link', { name: /Terrain Maarif/ })).toBeTruthy()
    expect(screen.queryByText('Ancien dossier')).toBeNull()
    // aucune donnée personnelle : l'identifiant du propriétaire n'est jamais affiché
    expect(screen.queryByText(/proprio-/)).toBeNull()
  })

  it('aucun dossier : un message clair', async () => {
    serveur({ liste: json({ content: [], page: 0, size: 50, totalElements: 0 }) })
    rendre('/admin')
    expect(await screen.findByText('Aucun dossier en attente. Tout est à jour.')).toBeTruthy()
  })
})

describe('un dossier', () => {
  it('montre la description, les équipements, les photos et la patente', async () => {
    serveur()
    rendre('/admin/dossiers/d1')
    expect(await screen.findByText('Gazon synthétique, éclairage de nuit.')).toBeTruthy()
    expect(screen.getByText('Chasubles')).toBeTruthy()
    expect(screen.getByRole('img', { name: 'Photo 1 sur 1 du terrain' }).getAttribute('src')).toBe('https://stockage.test/photo-1')
    expect(screen.getByRole('link', { name: /Ouvrir la patente \(PDF, 1,2 Mo\)/ }).getAttribute('href')).toBe('https://stockage.test/patente')
  })

  it('valider demande une confirmation, puis envoie la décision', async () => {
    const appels = serveur()
    const user = userEvent.setup()
    rendre('/admin/dossiers/d1')
    await user.click(await screen.findByRole('button', { name: /Valider le dossier/ }))
    expect(appels.some((a) => a.url.includes('/approve'))).toBe(false) // un premier clic n'envoie rien
    await user.click(screen.getByRole('button', { name: 'Oui, valider' }))
    expect(await screen.findByText(/Dossier validé/)).toBeTruthy()
    expect(appels.filter((a) => a.methode === 'POST' && a.url.endsWith('/api/v1/admin/venue-applications/d1/approve'))).toHaveLength(1)
  })

  it('un dossier déjà jugé (409) affiche un message utile', async () => {
    serveur({ decision: probleme(409) })
    const user = userEvent.setup()
    rendre('/admin/dossiers/d1')
    await user.click(await screen.findByRole('button', { name: /Valider le dossier/ }))
    await user.click(screen.getByRole('button', { name: 'Oui, valider' }))
    expect((await screen.findByRole('alert')).textContent).toContain('Ce dossier a déjà été jugé')
  })

  it('refuser exige un motif d’au moins 10 caractères, puis l’envoie', async () => {
    const appels = serveur()
    const user = userEvent.setup()
    rendre('/admin/dossiers/d1')
    const motif = await screen.findByLabelText('Motif du refus')

    await user.type(motif, 'Court')
    await user.click(screen.getByRole('button', { name: 'Refuser le dossier' }))
    expect(screen.getByText(/Le motif doit faire entre 10 et 500 caractères/)).toBeTruthy()
    expect(appels.some((a) => a.url.includes('/reject'))).toBe(false)

    await user.clear(motif)
    await user.type(motif, 'La patente est illisible, merci de déposer un scan net.')
    await user.click(screen.getByRole('button', { name: 'Refuser le dossier' }))
    expect(await screen.findByText(/Dossier refusé/)).toBeTruthy()
    const refus = appels.find((a) => a.url.endsWith('/d1/reject'))
    expect(refus && JSON.parse(refus.corps ?? '{}')).toEqual({ motif: 'La patente est illisible, merci de déposer un scan net.' })
  })

  it('personne ne juge son propre dossier : le 403 est expliqué', async () => {
    serveur({ decision: probleme(403) })
    const user = userEvent.setup()
    rendre('/admin/dossiers/d1')
    await user.click(await screen.findByRole('button', { name: /Valider le dossier/ }))
    await user.click(screen.getByRole('button', { name: 'Oui, valider' }))
    await waitFor(() => expect(screen.getByRole('alert').textContent).toContain('personne ne juge son propre dossier'))
  })
})
