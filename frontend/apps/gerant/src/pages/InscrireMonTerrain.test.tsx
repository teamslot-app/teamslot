import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router-dom'
import App from '../App'
import { AuthProvider } from '@teamslot/ui/auth/AuthContext'
import { session } from '@teamslot/ui/auth/session'

/** Jeton factice : seul le rôle de la charge utile compte pour l'affichage (le serveur vérifie la signature). */
const jeton = `en-tete.${btoa(JSON.stringify({ sub: 'u1', role: 'PLAYER' }))}.signature`
const DOSSIER = '/api/v1/venue-applications/me'

const json = (corps: unknown, status = 200) =>
  new Response(JSON.stringify(corps), { status, headers: { 'Content-Type': 'application/json' } })
const probleme = (status: number, type: string, extra: Record<string, unknown> = {}) =>
  json({ type: `https://teamslot.app/problems/${type}`, title: type, status, ...extra }, status)

const base = {
  id: 'd1',
  status: 'BROUILLON',
  photos: [] as unknown[],
  createdAt: '2026-12-07T10:00:00Z',
  updatedAt: '2026-12-07T10:00:00Z',
}
const photo = (id: string, position = 0) => ({ id, contentType: 'image/jpeg', sizeBytes: 250_000, position })
const complet = {
  ...base,
  name: 'Five Guéliz',
  address: 'Rue Ibn Aïcha, Marrakech',
  latitude: 31.6295,
  longitude: -8.0089,
  pricePerHour: { amount: 30000, currency: 'MAD' },
  acceptsOnSitePayment: true,
  equipment: [],
  photos: [photo('p1')],
  patente: { contentType: 'application/pdf', sizeBytes: 120_000, uploadedAt: '2026-12-07T10:00:00Z' },
}

type Appel = { cle: string; corps?: unknown }
type Route = (requete: Request) => Response | Promise<Response>

/** Faux serveur : une réponse par « MÉTHODE chemin » ; tout le reste répond 500 (un appel imprévu se voit). */
function serveur(routes: Record<string, Route>) {
  const appels: Appel[] = []
  vi.spyOn(globalThis, 'fetch').mockImplementation(async (entree) => {
    const requete = entree as Request
    const cle = `${requete.method} ${new URL(requete.url).pathname}`
    const corps = requete.headers.get('Content-Type')?.includes('json') ? await requete.clone().json() : undefined
    appels.push({ cle, corps })
    const route = routes[cle]
    return route ? route(requete) : json({ status: 500 }, 500)
  })
  return appels
}

const cles = (appels: Appel[]) => appels.map((a) => a.cle)
const fichier = (nom: string, type: string, taille = 1000) => new File([new Uint8Array(taille)], nom, { type })

function rendre() {
  return render(
    <MemoryRouter initialEntries={['/inscrire-mon-terrain']}>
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

describe('dossier du terrain (SCRUM-146)', () => {
  it('sans dossier (404) : le formulaire démarre à l’étape 1, rien n’est envoyé sans les champs obligatoires', async () => {
    const appels = serveur({ [`GET ${DOSSIER}`]: () => probleme(404, 'not-found') })
    const u = userEvent.setup()
    rendre()

    expect(await screen.findByRole('heading', { name: '1. Le terrain' })).toBeTruthy()
    await u.click(screen.getByRole('button', { name: 'Enregistrer et continuer' }))

    expect(screen.getByText('Donne un nom à ton terrain.')).toBeTruthy()
    expect(screen.getByText(/Indique le prix d’une heure/)).toBeTruthy()
    expect(cles(appels)).toEqual([`GET ${DOSSIER}`])
  })

  it('étape 1 : le brouillon part sur le serveur (prix en centimes, MAD), puis l’étape 2 prend le focus', async () => {
    const appels = serveur({
      [`GET ${DOSSIER}`]: () => probleme(404, 'not-found'),
      [`PUT ${DOSSIER}`]: async (r) => json({ ...base, ...(await r.json()) }),
    })
    const u = userEvent.setup()
    rendre()

    await u.type(await screen.findByLabelText('Nom du terrain'), 'Five Guéliz')
    await u.type(screen.getByLabelText('Prix d’une heure (MAD)'), '250,50')
    await u.click(screen.getByLabelText('J’accepte le paiement sur place'))
    await u.click(screen.getByRole('button', { name: '+ Ajouter un équipement' }))
    await u.type(screen.getByLabelText('Équipement 1'), 'Chasubles')
    await u.type(screen.getByLabelText('Supplément 1 (MAD)'), '20')
    await u.click(screen.getByRole('button', { name: 'Enregistrer et continuer' }))

    const titre = await screen.findByRole('heading', { name: '2. La localisation' })
    expect(document.activeElement).toBe(titre)
    expect(appels.find((a) => a.cle === `PUT ${DOSSIER}`)?.corps).toEqual({
      name: 'Five Guéliz',
      pricePerHour: { amount: 25050, currency: 'MAD' },
      acceptsOnSitePayment: true,
      equipment: [{ name: 'Chasubles', extraPrice: { amount: 2000, currency: 'MAD' } }],
    })
    expect(screen.getByRole('listitem', { current: 'step' }).textContent).toBe('2. La localisation')
  })

  it('étape 2 : un clic sur la carte remplit latitude et longitude, envoyées avec l’adresse', async () => {
    const debut = { ...base, name: 'Five Guéliz', pricePerHour: { amount: 30000, currency: 'MAD' } }
    const appels = serveur({
      [`GET ${DOSSIER}`]: () => json(debut),
      [`PUT ${DOSSIER}`]: async (r) => json({ ...debut, ...(await r.json()) }),
    })
    const u = userEvent.setup()
    rendre()

    await u.type(await screen.findByLabelText('Adresse du terrain'), 'Rue Ibn Aïcha, Marrakech')
    fireEvent.click(screen.getByTestId('carte-grille'), { clientX: 600, clientY: 300 })
    expect((screen.getByLabelText('Latitude') as HTMLInputElement).value).not.toBe('')
    expect((screen.getByLabelText('Longitude') as HTMLInputElement).value).not.toBe('')
    await u.click(screen.getByRole('button', { name: 'Enregistrer et continuer' }))

    expect(await screen.findByRole('heading', { name: '3. Les photos' })).toBeTruthy()
    const corps = appels.find((a) => a.cle === `PUT ${DOSSIER}`)?.corps as Record<string, unknown>
    expect(corps.address).toBe('Rue Ibn Aïcha, Marrakech')
    expect(typeof corps.latitude).toBe('number')
    expect(typeof corps.longitude).toBe('number')
  })

  it('la carte affiche l’attribution OpenStreetMap et ses tuiles en crossorigin, avec l’origine seule en Referer', async () => {
    serveur({ [`GET ${DOSSIER}`]: () => json({ ...base, name: 'Five', pricePerHour: { amount: 1, currency: 'MAD' } }) })
    rendre()
    expect(await screen.findByRole('link', { name: /contributeurs d.OpenStreetMap/ })).toBeTruthy()
    const tuile = screen.getByTestId('carte-grille').querySelector('img') as HTMLImageElement
    expect(tuile.getAttribute('src')).toMatch(/^https:\/\/tile\.openstreetmap\.org\/\d+\/\d+\/\d+\.png$/)
    expect(tuile.getAttribute('crossorigin')).toBe('anonymous')
    expect(tuile.getAttribute('referrerpolicy')).toBe('strict-origin')
  })

  it('photos : un fichier de plus de 5 Mo ou d’un autre type est refusé sans appel au serveur', async () => {
    const appels = serveur({ [`GET ${DOSSIER}`]: () => json({ ...complet, photos: [], patente: undefined }) })
    const u = userEvent.setup({ applyAccept: false })
    rendre()

    const choix = await screen.findByLabelText('Choisir des photos')
    await u.upload(choix, [fichier('gros.jpg', 'image/jpeg', 5 * 1024 * 1024 + 1), fichier('plan.gif', 'image/gif')])

    expect((await screen.findByRole('alert')).textContent).toMatch(/« gros\.jpg » dépasse 5 Mo\. « plan\.gif » n'est pas/)
    expect(cles(appels)).toEqual([`GET ${DOSSIER}`])
  })

  it('photos : la photo acceptée s’ajoute, le refus du serveur (400) s’affiche sous le champ', async () => {
    let n = 0
    const appels = serveur({
      [`GET ${DOSSIER}`]: () => json({ ...complet, photos: [], patente: undefined }),
      [`POST ${DOSSIER}/photos`]: () =>
        ++n === 1
          ? json(photo('p1'), 201)
          : probleme(400, 'invalid-request', { detail: 'Le fichier doit être une photo JPEG, PNG ou WebP.' }),
    })
    const u = userEvent.setup()
    rendre()

    await u.upload(await screen.findByLabelText('Choisir des photos'), [
      fichier('terrain.jpg', 'image/jpeg'),
      fichier('faux.png', 'image/png'),
    ])

    expect(await screen.findByRole('button', { name: 'Retirer la photo 1' })).toBeTruthy()
    expect((await screen.findByRole('alert')).textContent).toContain(
      '« faux.png » : Le fichier doit être une photo JPEG, PNG ou WebP.',
    )
    expect(cles(appels).filter((c) => c.startsWith('POST'))).toHaveLength(2)
  })

  it('photos : 6 au plus, les boutons d’ajout disparaissent ; « Continuer » exige au moins une photo', async () => {
    serveur({ [`GET ${DOSSIER}`]: () => json({ ...complet, photos: [], patente: undefined }) })
    const u = userEvent.setup()
    const { unmount } = rendre()
    await u.click(await screen.findByRole('button', { name: 'Continuer' }))
    expect(screen.getByText('Ajoute au moins une photo du terrain.')).toBeTruthy()
    unmount()

    vi.restoreAllMocks()
    const six = Array.from({ length: 6 }, (_, i) => photo(`p${i}`, i))
    serveur({ [`GET ${DOSSIER}`]: () => json({ ...complet, photos: six, patente: undefined }) })
    rendre()
    expect(await screen.findByRole('heading', { name: '4. La patente' })).toBeTruthy()
    await u.click(screen.getByRole('button', { name: 'Retour' }))
    expect(screen.getAllByRole('button', { name: /Retirer la photo/ })).toHaveLength(6)
    expect(screen.queryByLabelText('Choisir des photos')).toBeNull()
  })

  it('patente : déposée sur le serveur, puis indiquée comme reçue', async () => {
    const appels = serveur({
      [`GET ${DOSSIER}`]: () => json({ ...complet, patente: undefined }),
      [`PUT ${DOSSIER}/patente`]: () =>
        json({ contentType: 'application/pdf', sizeBytes: 120_000, uploadedAt: '2026-12-07T11:00:00Z' }),
    })
    const u = userEvent.setup()
    rendre()

    await u.upload(await screen.findByLabelText('Déposer ma patente'), fichier('patente.pdf', 'application/pdf'))

    expect(await screen.findByText(/Patente reçue \(PDF/)).toBeTruthy()
    expect(screen.getByLabelText('Remplacer ma patente')).toBeTruthy()
    expect(cles(appels)).toContain(`PUT ${DOSSIER}/patente`)
  })

  it('envoi refusé car incomplet (409) : retour à l’étape qui manque, avec la liste', async () => {
    serveur({
      [`GET ${DOSSIER}`]: () => json(complet),
      [`POST ${DOSSIER}/submit`]: () => probleme(409, 'application-incomplete', { missing: ['patente'] }),
    })
    const u = userEvent.setup()
    rendre()

    await u.click(await screen.findByRole('button', { name: 'Envoyer mon dossier' }))

    expect(await screen.findByRole('heading', { name: '4. La patente' })).toBeTruthy()
  })

  it('envoi accepté : le dossier passe « en attente » et n’est plus modifiable', async () => {
    serveur({
      [`GET ${DOSSIER}`]: () => json(complet),
      [`POST ${DOSSIER}/submit`]: () => json({ ...complet, status: 'EN_ATTENTE', submittedAt: '2026-12-07T12:00:00Z' }),
    })
    const u = userEvent.setup()
    rendre()

    await u.click(await screen.findByRole('button', { name: 'Envoyer mon dossier' }))

    expect(await screen.findByText(/Dossier envoyé le 7 décembre 2026/)).toBeTruthy()
    expect(screen.queryByRole('button', { name: /Envoyer|Enregistrer/ })).toBeNull()
  })

  it('dossier refusé : le motif s’affiche, on corrige depuis l’étape 1 et on renvoie', async () => {
    serveur({
      [`GET ${DOSSIER}`]: () => json({ ...complet, status: 'REFUSE', refusalReason: 'La patente est illisible.' }),
    })
    rendre()

    expect(await screen.findByText('La patente est illisible.')).toBeTruthy()
    expect(screen.getByRole('heading', { name: '1. Le terrain' })).toBeTruthy()
    expect((screen.getByLabelText('Nom du terrain') as HTMLInputElement).value).toBe('Five Guéliz')
  })

  it('dossier validé : explique le délai avant l’ouverture de l’espace gérant', async () => {
    serveur({ [`GET ${DOSSIER}`]: () => json({ ...complet, status: 'VALIDE', venueId: 'v1' }) })
    rendre()
    expect(await screen.findByText(/Ton terrain est validé/)).toBeTruthy()
    expect(screen.getByText(/15 minutes au plus/)).toBeTruthy()
  })

  it('dossier déjà envoyé ailleurs (409 application-not-editable) : la page relit le dossier', async () => {
    let lectures = 0
    serveur({
      [`GET ${DOSSIER}`]: () => json(++lectures === 1 ? { ...base, name: 'Five' } : { ...complet, status: 'EN_ATTENTE' }),
      [`PUT ${DOSSIER}`]: () => probleme(409, 'application-not-editable'),
    })
    const u = userEvent.setup()
    rendre()

    await u.type(await screen.findByLabelText('Prix d’une heure (MAD)'), '300')
    await u.click(screen.getByRole('button', { name: 'Enregistrer et continuer' }))

    await waitFor(() => expect(lectures).toBe(2))
    expect(await screen.findByText(/un administrateur TeamSlot le vérifie/)).toBeTruthy()
  })

  it('serveur indisponible au chargement : message et bouton « Réessayer »', async () => {
    serveur({ [`GET ${DOSSIER}`]: () => json({ status: 500 }, 500) })
    rendre()
    expect(await screen.findByRole('button', { name: 'Réessayer' })).toBeTruthy()
    expect(screen.getByRole('alert').textContent).toMatch(/Une erreur est survenue/)
  })
})
