import { createApi } from '@teamslot/shared'
import { fireEvent, render, screen, waitFor } from '@testing-library/react-native'
import { router } from 'expo-router'

import PageMatch from '../app/(connecte)/matchs/[matchId]'
import Profil from '../app/(connecte)/profil'
import Connexion from '../app/connexion'
import MotDePasseOublie from '../app/mot-de-passe-oublie'
import { lire, vider } from '../src/auth/passage'
import { session } from '../src/auth/session'
import { choisirPhoto } from '../src/joueurs/choisirPhoto'
import { oublierPhoto } from '../src/joueurs/photos'
import { oublierTerrains } from '../src/terrains/donnees'

jest.mock('../src/joueurs/choisirPhoto', () => ({
  choisirPhoto: jest.fn(),
  PhotoRefusee: class PhotoRefusee extends Error {},
}))

let mockParametres: Record<string, string> = {}
jest.mock('expo-router', () => ({
  router: { push: jest.fn(), replace: jest.fn(), navigate: jest.fn() },
  Redirect: () => null,
  useLocalSearchParams: () => mockParametres,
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
    return json({}, 404)
  },
})
jest.mock('../src/api', () => ({ api: () => mockFaux }))

const chemin =
  (methode: string, chemin: string, reponse: () => Response): Route =>
  (url, requete) =>
    requete.method === methode && url.pathname === chemin ? reponse() : null

const LAILA = { id: 'u-laila', displayName: 'Laila', hasPhoto: true }

beforeEach(async () => {
  await session.fermer()
  jest.clearAllMocks()
  oublierTerrains()
  vider()
  ;['moi', LAILA.id].forEach(oublierPhoto)
  requetes.length = 0
  mockParametres = { matchId: 'm1' }
  routes = [
    chemin('GET', '/api/v1/users/me', () =>
      json({ id: 'moi', displayName: 'Aya', phone: '+212612345678', email: 'aya.t@exemple.ma' }),
    ),
  ]
})

it('« la » propose Laila avec sa photo ; on ajoute son compte, pas un texte', async () => {
  let ajoutee = false
  routes.push(
    chemin('GET', '/api/v1/matches/m1', () =>
      json({ id: 'm1', status: 'CONFIRMED', openSpots: 0 }),
    ),
    chemin('GET', '/api/v1/matches/m1/join-requests', () => json([])),
    chemin('GET', '/api/v1/matches/m1/participants', () =>
      json(ajoutee ? [{ id: 'p1', userId: LAILA.id }] : []),
    ),
    chemin('GET', '/api/v1/users', () => json([LAILA])),
    chemin('GET', '/api/v1/users/summaries', () => json([LAILA])),
    chemin('GET', '/api/v1/users/u-laila/photo', () => json({ image: 'QUJD' })),
    chemin('POST', '/api/v1/matches/m1/participants', () => {
      ajoutee = true
      return json({ id: 'p1', userId: LAILA.id }, 201)
    }),
  )
  await render(<PageMatch />)

  await fireEvent.changeText(await screen.findByLabelText('Ajouter un joueur TeamSlot'), 'la')
  const option = await screen.findByRole('button', { name: 'Choisir Laila' })
  expect(await screen.findByTestId('photo-joueur', { includeHiddenElements: true })).toHaveProp(
    'source',
    { uri: 'data:image/jpeg;base64,QUJD' },
  )
  await fireEvent.press(option)
  await fireEvent.press(screen.getByRole('button', { name: 'Ajouter Laila' }))

  expect(await screen.findByText('Ami ajouté.')).toBeOnTheScreen()
  const envoi = requetes.find((r) => r.method === 'POST')
  expect(await envoi?.clone().json()).toEqual({ userId: LAILA.id })
  expect(await screen.findByText('Laila')).toBeOnTheScreen()
})

it('surnom inconnu : signalé, rien à valider', async () => {
  routes.push(
    chemin('GET', '/api/v1/matches/m1', () =>
      json({ id: 'm1', status: 'CONFIRMED', openSpots: 0 }),
    ),
    chemin('GET', '/api/v1/matches/m1/join-requests', () => json([])),
    chemin('GET', '/api/v1/matches/m1/participants', () => json([])),
    chemin('GET', '/api/v1/users', () => json([])),
  )
  await render(<PageMatch />)
  await fireEvent.changeText(await screen.findByLabelText('Ajouter un joueur TeamSlot'), 'zzz')

  expect(await screen.findByText(/Aucun joueur inscrit sur TeamSlot/)).toBeOnTheScreen()
  expect(screen.queryByRole('button', { name: /^Ajouter / })).toBeNull()
})

it('photo de profil : choisir, enregistrer, supprimer ; annuler n’envoie rien', async () => {
  let photo: string | null = null
  routes.push(
    chemin('GET', '/api/v1/users/moi/photo', () =>
      photo ? json({ image: photo }) : json({}, 404),
    ),
    chemin('PUT', '/api/v1/users/me/photo', () => {
      photo = 'UEhPVE8='
      return new Response(null, { status: 204 })
    }),
    chemin('DELETE', '/api/v1/users/me/photo', () => {
      photo = null
      return new Response(null, { status: 204 })
    }),
  )
  await render(<Profil />)
  jest.mocked(choisirPhoto).mockResolvedValueOnce(null)
  await fireEvent.press(await screen.findByRole('link', { name: 'Ajouter une photo' }))
  expect(requetes.some((r) => r.method === 'PUT')).toBe(false)

  jest.mocked(choisirPhoto).mockResolvedValueOnce('UEhPVE8=')
  await fireEvent.press(await screen.findByRole('link', { name: 'Ajouter une photo' }))
  expect(await screen.findByText('Photo enregistrée.')).toBeOnTheScreen()
  const envoi = requetes.find((r) => r.method === 'PUT')
  expect(await envoi?.clone().json()).toEqual({ image: 'UEhPVE8=' })

  await fireEvent.press(await screen.findByRole('link', { name: 'Supprimer la photo' }))
  expect(await screen.findByText('Photo supprimée.')).toBeOnTheScreen()
})

it('changer mon mot de passe : actuel faux expliqué, puis nouveaux jetons gardés', async () => {
  let essais = 0
  routes.push(
    chemin('PUT', '/api/v1/users/me/password', () =>
      ++essais === 1
        ? json({ type: 'https://teamslot.app/problems/wrong-password' }, 400)
        : json({ accessToken: 'n', refreshToken: 'r2', expiresIn: 900 }),
    ),
  )
  const ouvrir = jest.spyOn(session, 'ouvrir')
  await render(<Profil />)
  await fireEvent.press(await screen.findByRole('link', { name: 'Changer mon mot de passe' }))
  await fireEvent.changeText(screen.getByLabelText('Mot de passe actuel'), 'Ancien-Secret-1')
  await fireEvent.changeText(screen.getByLabelText('Nouveau mot de passe'), 'Nouveau-Secret-2027')
  await fireEvent.changeText(
    screen.getByLabelText('Confirme le nouveau mot de passe'),
    'Nouveau-Secret-2027',
  )
  const valider = () =>
    fireEvent.press(screen.getByRole('button', { name: 'Enregistrer le mot de passe' }))
  await valider()
  expect(await screen.findByText('Le mot de passe actuel n’est pas le bon.')).toBeOnTheScreen()
  await valider()

  expect(await screen.findByText(/Mot de passe changé/)).toBeOnTheScreen()
  expect(ouvrir).toHaveBeenCalledWith(expect.objectContaining({ refreshToken: 'r2' }))
})

it('mot de passe oublié : depuis la connexion, code puis nouveau mot de passe', async () => {
  const connexion = await render(<Connexion />)
  await fireEvent.press(screen.getByRole('link', { name: 'Mot de passe oublié ?' }))
  expect(router.push).toHaveBeenCalledWith('/mot-de-passe-oublie')
  await connexion.unmount()

  routes.push(
    chemin('POST', '/api/v1/auth/password/forgot', () => new Response(null, { status: 202 })),
    chemin('POST', '/api/v1/auth/password/reset', () => new Response(null, { status: 204 })),
  )
  await render(<MotDePasseOublie />)
  await fireEvent.changeText(screen.getByLabelText('Adresse e-mail du compte'), 'aya.t@exemple.ma')
  await fireEvent.press(screen.getByRole('button', { name: 'Recevoir un code' }))
  await fireEvent.changeText(await screen.findByLabelText('Code reçu par e-mail'), '123456')
  await fireEvent.changeText(screen.getByLabelText('Nouveau mot de passe'), 'Nouveau-Secret-2027')
  await fireEvent.changeText(
    screen.getByLabelText('Confirme le nouveau mot de passe'),
    'Nouveau-Secret-2027',
  )
  await fireEvent.press(screen.getByRole('button', { name: 'Changer mon mot de passe' }))

  await waitFor(() => expect(router.replace).toHaveBeenCalledWith('/connexion'))
  expect(lire().info).toMatch(/Mot de passe changé/)
})
