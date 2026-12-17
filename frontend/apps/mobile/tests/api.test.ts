import { creerApi } from '../src/api'
import { session } from '../src/auth/session'

describe('creerApi (client @teamslot/shared)', () => {
  afterEach(() => session.fermer())

  it('appelle la passerelle configurée avec le jeton d’accès en mémoire', async () => {
    const requetes: Request[] = []
    const fauxReseau = async (requete: Request) => {
      requetes.push(requete)
      return new Response(JSON.stringify([]), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      })
    }
    session.ouvrir({ accessToken: 'jeton-de-test', refreshToken: 'refresh-de-test' })

    const api = creerApi('https://api.exemple.ma', fauxReseau)
    await api.notification.GET('/api/v1/notifications')

    expect(requetes).toHaveLength(1)
    expect(requetes[0].url).toBe('https://api.exemple.ma/api/v1/notifications')
    expect(requetes[0].headers.get('Authorization')).toBe('Bearer jeton-de-test')
  })

  it('n’envoie pas d’en-tête Authorization sans session', async () => {
    let entete: string | null = 'non lu'
    const fauxReseau = async (requete: Request) => {
      entete = requete.headers.get('Authorization')
      return new Response('{}', { status: 200, headers: { 'Content-Type': 'application/json' } })
    }

    await creerApi('https://api.exemple.ma', fauxReseau).venue.GET('/api/v1/venues')

    expect(entete).toBeNull()
  })
})
