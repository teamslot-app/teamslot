import { cleanup, render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router-dom'
import { afterEach, describe, expect, it } from 'vitest'
import App from './App'
import { AuthProvider } from './auth/AuthContext'

function ouvrir(chemin: string) {
  return render(
    <MemoryRouter initialEntries={[chemin]}>
      <AuthProvider>
        <App />
      </AuthProvider>
    </MemoryRouter>,
  )
}

afterEach(cleanup)

describe('accueil', () => {
  it("l'accroche part du problème du visiteur, et couvre tout le Maroc", () => {
    ouvrir('/')
    expect(screen.getByRole('heading', { level: 1 }).textContent).toBe('Fini les 40 messages pour un 5 contre 5.')
    expect(screen.getByText(/Partout au Maroc, en quelques minutes/)).toBeTruthy()
  })

  it('le bandeau cite des villes de tout le Maroc, du nord au sud, une seule fois pour les lecteurs d’écran', () => {
    ouvrir('/')
    const villes = within(screen.getByRole('list', { name: 'Partout au Maroc' }))
      .getAllByRole('listitem')
      .map((v) => v.textContent)
    expect(villes).toEqual(expect.arrayContaining(['Tanger', 'Casablanca', 'Marrakech', 'Oujda', 'Laâyoune', 'Dakhla']))
    expect(villes.length).toBeGreaterThan(10)
  })

  it("le bouton principal de l'accroche mène à l'inscription", async () => {
    ouvrir('/')
    const accroche = screen.getByRole('heading', { level: 1 }).closest('section') as HTMLElement
    await userEvent.click(within(accroche).getByRole('link', { name: 'Créer mon compte' }))
    expect(screen.getByRole('heading', { level: 1 }).textContent).toBe('Créer un compte')
  })

  it('« Se connecter » mène à la connexion', async () => {
    ouvrir('/')
    await userEvent.click(screen.getByRole('link', { name: 'Se connecter' }))
    expect(screen.getByRole('heading', { level: 1 }).textContent).toBe('Connexion')
  })

  it("une adresse inconnue renvoie à l'accueil", () => {
    ouvrir('/nimporte-quoi')
    expect(screen.getAllByRole('link', { name: 'Créer mon compte' }).length).toBeGreaterThan(0)
  })

  it('présente avant / avec TeamSlot, les atouts, la confiance et les étapes', () => {
    ouvrir('/')
    const titres = screen.getAllByRole('heading', { level: 2 }).map((h) => h.textContent)
    expect(titres).toEqual(
      expect.arrayContaining([
        'Moins d’organisation. Plus de foot.',
        'Tout ton match, au même endroit.',
        'Ton numéro reste privé.',
        'Comment ça marche',
        'Ton prochain match commence ici.',
      ]),
    )
    expect(screen.getAllByRole('heading', { level: 3 }).map((h) => h.textContent)).toEqual(
      expect.arrayContaining(['Avant', 'Avec TeamSlot', 'Complète ton équipe', 'Paie ta part']),
    )
  })

  it('aucune donnée inventée présentée comme réelle : exemple et illustration signalés, ni avis ni chiffre d’utilisateurs', () => {
    const { container } = ouvrir('/')
    expect(screen.getByRole('complementary', { name: 'Exemple de réservation' })).toBeTruthy()
    expect(screen.getByText(/Illustration/)).toBeTruthy()
    expect(container.textContent).not.toMatch(/★|avis|utilisateurs|joueurs inscrits/i)
  })

  it('« Comment ça marche » mène à la section des étapes', () => {
    ouvrir('/')
    expect(screen.getByRole('link', { name: 'Comment ça marche' }).getAttribute('href')).toBe('#comment')
    expect(document.getElementById('comment')).toBeTruthy()
  })

  it("sans WebGL (ou animations réduites) : ballon dessiné, décoratif, pas de 3D ni de consigne de défilement", () => {
    const { container } = ouvrir('/')
    expect(container.querySelector('canvas')).toBeNull()
    expect(container.querySelector('.ballon-css')?.getAttribute('aria-hidden')).toBe('true')
    expect(screen.queryByText(/suivre le ballon/)).toBeNull()
    expect(container.querySelector('img')).toBeNull()
  })
})
