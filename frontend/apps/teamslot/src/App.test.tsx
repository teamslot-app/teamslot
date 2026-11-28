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
  it("affiche une seule accroche, qui couvre tout le Maroc", () => {
    ouvrir('/')
    expect(screen.getByRole('heading', { level: 1 }).textContent).toBe('Réserve ton terrain. Organise ton match.')
    expect(screen.getByText(/De Tanger à Laâyoune/)).toBeTruthy()
    expect(screen.queryByText(/Marrakech/)).toBeNull()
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

  it('présente le parcours en trois étapes : trouve, organise, paie', () => {
    ouvrir('/')
    const etapes = screen.getAllByRole('heading', { level: 2 }).map((h) => h.textContent)
    expect(etapes).toEqual(
      expect.arrayContaining(['Le bon terrain.Au bon moment.', 'Ton équipe.Au complet.', 'Ta part.Comme tu veux.']),
    )
    expect(screen.getByText('03 — Paie')).toBeTruthy()
  })

  it('les cartes sont signalées comme des exemples, jamais comme de vraies réservations', () => {
    ouvrir('/')
    expect(screen.getByRole('complementary', { name: 'Exemple de réservation' })).toBeTruthy()
    const terrains = screen.getByRole('list', { name: 'Exemples de terrains' })
    expect(within(terrains).getAllByText('Exemple')).toHaveLength(3)
    expect(screen.getByRole('figure', { name: /Illustration/ })).toBeTruthy()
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
