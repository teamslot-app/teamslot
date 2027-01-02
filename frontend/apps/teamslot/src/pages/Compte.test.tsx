import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router-dom'
import { AuthProvider } from '@teamslot/ui/auth/AuthContext'
import { session } from '@teamslot/ui/auth/session'
import App from '../App'
import { oublierPhoto } from '../joueurs/photos'

/** Suggestions de joueurs, photo de profil, mot de passe changé ou oublié. */
const json = (corps: unknown, status = 200) =>
  new Response(JSON.stringify(corps), { status, headers: { 'Content-Type': 'application/json' } })
const probleme = (status: number, type = 'x', plus = {}) =>
  new Response(JSON.stringify({ type: `https://teamslot.app/problems/${type}`, title: 'x', status, ...plus }), {
    status,
    headers: { 'Content-Type': 'application/problem+json' },
  })
const vide = (status = 204) => new Response(null, { status })
const LAILA = { id: 'u-laila', displayName: 'Laila', hasPhoto: true }
const LAMIA = { id: 'u-lamia', displayName: 'Lamia', hasPhoto: false }
const MATCH = {
  id: 'm1', status: 'PENDING_PAYMENT', venueId: 't1', openSpots: 0, maxPlayers: 10,
  startsAt: new Date(Date.now() + 86_400_000).toISOString(),
}

type Appel = { cle: string; recherche: string; corps: unknown }
function serveur(routes: Record<string, () => Response>) {
  const appels: Appel[] = []
  const toutes: Record<string, () => Response> = {
    'GET /api/v1/notifications': () => json({ items: [] }),
    'GET /api/v1/users/me': () => json({ id: 'moi', displayName: 'Aya', phone: '+212612345678', email: 'aya.t@exemple.ma' }),
    'GET /api/v1/matches/m1': () => json(MATCH),
    'GET /api/v1/matches/m1/participants': () => json([]),
    'GET /api/v1/matches/m1/join-requests': () => json([]),
    ...routes,
  }
  vi.spyOn(globalThis, 'fetch').mockImplementation(async (entree) => {
    const r = entree as Request
    const url = new URL(r.url)
    const cle = `${r.method} ${url.pathname}`
    const texte = await r.clone().text()
    appels.push({ cle, recherche: url.search, corps: texte ? JSON.parse(texte) : undefined })
    return (toutes[cle] ?? (() => probleme(404)))()
  })
  return appels
}
const rendre = (page: string) =>
  render(
    <MemoryRouter initialEntries={[page]}>
      <AuthProvider>
        <App />
      </AuthProvider>
    </MemoryRouter>,
  )

beforeEach(() => session.ouvrir({ accessToken: 'a.b.c', refreshToken: 'r' }))
afterEach(() => {
  cleanup()
  vi.restoreAllMocks()
  vi.unstubAllGlobals()
  session.fermer()
  ;['moi', LAILA.id].forEach(oublierPhoto)
})

describe('ajouter un joueur avec des suggestions', () => {
  it('« la » propose Laila et Lamia, avec la photo ; le choix envoie son compte, pas un texte', async () => {
    let ajoutee = false
    const appels = serveur({
      'GET /api/v1/users': () => json([LAILA, LAMIA]),
      'GET /api/v1/users/u-laila/photo': () => json({ image: 'QUJD' }),
      'GET /api/v1/users/summaries': () => json([LAILA]),
      'GET /api/v1/matches/m1/participants': () => json(ajoutee ? [{ id: 'p1', userId: LAILA.id }] : []),
      'POST /api/v1/matches/m1/participants': () => {
        ajoutee = true
        return json({ id: 'p1', userId: LAILA.id }, 201)
      },
    })
    rendre('/matchs/m1')
    const champ = await screen.findByRole('combobox', { name: 'Ajouter un joueur TeamSlot' })

    await userEvent.type(champ, 'l')
    await new Promise((r) => setTimeout(r, 350))
    expect(appels.some((a) => a.cle === 'GET /api/v1/users')).toBe(false) // 2 lettres au moins
    await userEvent.type(champ, 'a')
    const laila = await screen.findByRole('option', { name: 'Laila' })
    expect(screen.getByRole('option', { name: 'Lamia' })).toBeTruthy()
    await waitFor(() => expect(laila.querySelector('img')?.getAttribute('src')).toBe('data:image/jpeg;base64,QUJD'))
    expect(appels.filter((a) => a.cle === 'GET /api/v1/users').map((a) => a.recherche)).toEqual(['?displayName=la'])

    await userEvent.keyboard('{ArrowDown}{ArrowUp}{Enter}')
    await userEvent.click(screen.getByRole('button', { name: 'Ajouter Laila' }))

    expect(await screen.findByText('Ami ajouté.')).toBeTruthy()
    expect(appels.find((a) => a.cle === 'POST /api/v1/matches/m1/participants')?.corps).toEqual({ userId: LAILA.id })
    expect(await screen.findByText('Laila')).toBeTruthy() // son surnom, plus « Joueur avec compte »
  })

  it('un surnom inconnu est signalé et ne peut pas être envoyé', async () => {
    const appels = serveur({ 'GET /api/v1/users': () => json([]) })
    rendre('/matchs/m1')
    await userEvent.type(await screen.findByRole('combobox', { name: 'Ajouter un joueur TeamSlot' }), 'zzz{Enter}')

    expect(await screen.findByText(/Aucun joueur inscrit sur TeamSlot/)).toBeTruthy()
    await userEvent.keyboard('{Enter}')
    expect(screen.queryByRole('button', { name: /^Ajouter / })).toBeNull()
    expect(appels.some((a) => a.cle.startsWith('POST'))).toBe(false)
  })
})

describe('photo de profil', () => {
  it('réduit l’image avant l’envoi, l’affiche, puis la supprime', async () => {
    let photo: string | null = null
    const appels = serveur({
      'GET /api/v1/users/moi/photo': () => (photo ? json({ image: photo }) : probleme(404)),
      'PUT /api/v1/users/me/photo': () => {
        photo = 'UkVEVUlURQ=='
        return vide()
      },
      'DELETE /api/v1/users/me/photo': () => {
        photo = null
        return vide()
      },
    })
    const close = vi.fn()
    vi.stubGlobal('createImageBitmap', vi.fn(async () => ({ width: 4000, height: 3000, close })))
    const drawImage = vi.fn()
    vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue({ drawImage, fillRect: vi.fn() } as never)
    vi.spyOn(HTMLCanvasElement.prototype, 'toDataURL').mockReturnValue('data:image/jpeg;base64,UkVEVUlURQ==')
    rendre('/profil')
    await screen.findByRole('button', { name: 'Ajouter une photo' })

    await userEvent.upload(screen.getByLabelText('Choisir une photo de profil'), new File(['x'], 'moi.jpg', { type: 'image/jpeg' }))

    expect(await screen.findByText('Photo enregistrée.')).toBeTruthy()
    expect(drawImage.mock.calls[0].slice(1)).toEqual([500, 0, 3000, 3000, 0, 0, 512, 512]) // carré centré
    expect(appels.find((a) => a.cle.startsWith('PUT'))?.corps).toEqual({ image: 'UkVEVUlURQ==' })
    await userEvent.click(await screen.findByRole('button', { name: 'Supprimer la photo' }))
    expect(await screen.findByText('Photo supprimée.')).toBeTruthy()
    expect(await screen.findByRole('button', { name: 'Ajouter une photo' })).toBeTruthy()
  })

  it('refuse un fichier qui n’est pas une image, sans rien envoyer', async () => {
    const appels = serveur({})
    rendre('/profil')
    fireEvent.change(await screen.findByLabelText('Choisir une photo de profil'), {
      target: { files: [new File(['%PDF'], 'cv.pdf', { type: 'application/pdf' })] },
    })
    expect(await screen.findByText(/JPEG, PNG ou WebP/)).toBeTruthy()
    expect(appels.some((a) => a.cle.startsWith('PUT'))).toBe(false)
  })
})

describe('changer mon mot de passe', () => {
  async function remplir(actuel: string, nouveau: string, confirmation = nouveau) {
    await userEvent.click(await screen.findByRole('button', { name: 'Changer mon mot de passe' }))
    await userEvent.type(screen.getByLabelText('Mot de passe actuel'), actuel)
    await userEvent.type(screen.getByLabelText('Nouveau mot de passe'), nouveau)
    await userEvent.type(screen.getByLabelText('Confirme le nouveau mot de passe'), confirmation)
    await userEvent.click(screen.getByRole('button', { name: 'Enregistrer le mot de passe' }))
  }

  it('envoie l’ancien et le nouveau, puis garde la session avec les nouveaux jetons', async () => {
    const appels = serveur({
      'PUT /api/v1/users/me/password': () => json({ accessToken: 'n.n.n', refreshToken: 'r2', expiresIn: 900 }),
    })
    rendre('/profil')
    await remplir('Ancien-Secret-1', 'Essai-Essai-1')

    expect(await screen.findByText(/Mot de passe changé/)).toBeTruthy()
    expect(appels.find((a) => a.cle.startsWith('PUT'))?.corps).toEqual({
      currentPassword: 'Ancien-Secret-1',
      newPassword: 'Essai-Essai-1',
    })
    expect(session.refreshToken()).toBe('r2')
  })

  it('mot de passe actuel faux : message clair, toujours connecté', async () => {
    serveur({ 'PUT /api/v1/users/me/password': () => probleme(400, 'wrong-password') })
    rendre('/profil')
    await remplir('Pas-Le-Bon-1234', 'Essai-Essai-1')
    expect(await screen.findByText('Le mot de passe actuel n’est pas le bon.')).toBeTruthy()
    expect(session.estConnecte()).toBe(true)
  })

  it('confirmation différente : rien n’est envoyé', async () => {
    const appels = serveur({})
    rendre('/profil')
    await remplir('Ancien-Secret-1', 'Essai-Essai-1', 'Essai-Essai-2')
    expect(await screen.findByText(/sont différents/)).toBeTruthy()
    expect(appels.some((a) => a.cle.startsWith('PUT'))).toBe(false)
  })
})

describe('mot de passe oublié', () => {
  beforeEach(() => session.fermer())

  it.each(['/connexion', '/inscription'])('lien visible sur %s', async (page) => {
    serveur({})
    rendre(page)
    await userEvent.click(await screen.findByRole('link', { name: 'Mot de passe oublié ?' }))
    expect(await screen.findByRole('heading', { name: 'Mot de passe oublié' })).toBeTruthy()
  })

  it('e-mail, code et nouveau mot de passe, puis retour à la connexion', async () => {
    let essais = 0
    const appels = serveur({
      'POST /api/v1/auth/password/forgot': () => vide(202),
      'POST /api/v1/auth/password/reset': () => (++essais === 1 ? probleme(400, 'invalid-code') : vide()),
    })
    rendre('/mot-de-passe-oublie')
    await userEvent.type(await screen.findByLabelText('Adresse e-mail du compte'), 'aya.t@exemple.ma')
    await userEvent.click(screen.getByRole('button', { name: 'Recevoir un code' }))

    expect(await screen.findByText(/Si un compte utilise aya.t@exemple.ma/)).toBeTruthy()
    await userEvent.type(screen.getByLabelText('Code reçu par e-mail'), '123456')
    await userEvent.type(screen.getByLabelText('Nouveau mot de passe'), 'Essai-Essai-1')
    await userEvent.type(screen.getByLabelText('Confirme le nouveau mot de passe'), 'Essai-Essai-1')
    await userEvent.click(screen.getByRole('button', { name: 'Changer mon mot de passe' }))
    expect(await screen.findByText(/Ce code n’est pas le bon/)).toBeTruthy()
    await userEvent.click(screen.getByRole('button', { name: 'Changer mon mot de passe' }))

    expect(await screen.findByText('Mot de passe changé. Tu peux te connecter.')).toBeTruthy()
    expect(appels.filter((a) => a.cle.endsWith('/reset')).at(-1)?.corps).toEqual({
      email: 'aya.t@exemple.ma',
      code: '123456',
      newPassword: 'Essai-Essai-1',
    })
  })
})
