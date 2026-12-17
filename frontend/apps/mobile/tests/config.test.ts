import { ConfigurationInvalide, lireApiUrl } from '../src/config'

describe('lireApiUrl (adresse de la passerelle)', () => {
  it('accepte une adresse https et retire le « / » final', () => {
    expect(lireApiUrl('https://api.exemple.ma/')).toBe('https://api.exemple.ma')
    expect(lireApiUrl(' https://api.exemple.ma:8443 ')).toBe('https://api.exemple.ma:8443')
  })

  it.each([
    'http://localhost:8080',
    'http://127.0.0.1:8080',
    'http://10.0.2.2:8080',
    'http://172.20.1.5:8080',
    'http://192.168.1.2:8080',
  ])('accepte http pour une adresse locale de développement : %s', (adresse) => {
    expect(lireApiUrl(adresse)).toBe(adresse)
  })

  it.each([
    'http://api.exemple.ma',
    'http://8.8.8.8:8080',
    'http://172.32.0.1:8080',
    'http://100.64.0.1:8080',
    'http://192.168.1.2.exemple.ma',
  ])('refuse http hors du réseau local : %s', (adresse) => {
    expect(() => lireApiUrl(adresse)).toThrow(/doit utiliser https/)
  })

  it('refuse une adresse absente avec un message qui dit quoi faire', () => {
    expect(() => lireApiUrl(undefined)).toThrow(ConfigurationInvalide)
    expect(() => lireApiUrl('  ')).toThrow(
      /EXPO_PUBLIC_API_URL dans frontend\/apps\/mobile\/\.env\.local/,
    )
  })

  it.each([
    'api.exemple.ma',
    'ftp://api.exemple.ma',
    'https://api.exemple.ma/api/v1',
    'https://a@b.ma',
  ])('refuse une adresse mal formée : %s', (adresse) => {
    expect(() => lireApiUrl(adresse)).toThrow(/adresse complète sans chemin/)
  })
})
