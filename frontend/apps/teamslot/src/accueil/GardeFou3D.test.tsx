import { afterEach, describe, expect, it, vi } from 'vitest'
import { cleanup, render, screen } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import App from '../App'
import { AuthProvider } from '@teamslot/ui/auth/AuthContext'

// La 3D est « possible » (WebGL présent), mais la sphère plante au premier rendu, comme avec un pilote défaillant.
vi.mock('./peutAfficher3D', () => ({ peutAfficher3D: () => true }))
vi.mock('./SphereParticules', () => ({
  default: () => {
    throw new Error('WebGL : contexte perdu')
  },
}))

afterEach(() => {
  cleanup()
  vi.restoreAllMocks()
})

describe('garde-fou de la sphère 3D', () => {
  it('si la 3D plante, la page reste affichée et la sphère CSS prend la place (plus d’écran noir)', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {}) // React journalise l'erreur attrapée
    const avertissement = vi.spyOn(console, 'warn').mockImplementation(() => {})
    const { container } = render(
      <MemoryRouter initialEntries={['/']}>
        <AuthProvider>
          <App />
        </AuthProvider>
      </MemoryRouter>,
    )

    expect(await screen.findByRole('heading', { level: 1 })).toBeTruthy()
    await vi.waitFor(() => expect(container.querySelector('.sphere-css')).not.toBeNull())
    expect(container.querySelector('.accueil')?.classList.contains('avec-3d')).toBe(false)
    expect(screen.getAllByRole('link', { name: /Créer mon compte/ }).length).toBeGreaterThan(0)
    expect(avertissement).toHaveBeenCalledWith('Sphère 3D désactivée après une erreur :', 'WebGL : contexte perdu', expect.anything())
  })
})
