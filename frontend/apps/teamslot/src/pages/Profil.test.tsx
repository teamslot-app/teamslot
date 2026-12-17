import { afterEach, describe, expect, it, vi } from 'vitest'
import { cleanup, render, screen } from '@testing-library/react'
import Profil from './Profil'

const json = (data: unknown, status = 200) =>
  new Response(JSON.stringify(data), { status, headers: { 'Content-Type': 'application/json' } })

const profil = { id: 'moi', displayName: 'Laila', phone: '+212600000000' }

afterEach(() => {
  cleanup()
  vi.restoreAllMocks()
})

describe('Profil : statistiques (SCRUM-166)', () => {
  it('affiche mes statistiques, avec « Nouveau » tant que la fiabilité est inconnue', async () => {
    vi.spyOn(globalThis, 'fetch').mockImplementation(async (input) => {
      const r = input as Request
      const chemin = new URL(r.url).pathname
      if (chemin === '/api/v1/users/me') return json(profil)
      if (chemin === '/api/v1/players/me/stats')
        return json({ userId: 'moi', matchesPlayed: 2, wins: 1, mvpCount: 1, reliabilityScore: null, noShowCount: 0 })
      return json({}, 500)
    })
    render(<Profil />)
    expect(await screen.findByRole('heading', { name: 'Mes statistiques' })).toBeTruthy()
    expect(screen.getByText('Matchs joués').nextElementSibling?.textContent).toBe('2')
    expect(screen.getByText('Victoires').nextElementSibling?.textContent).toBe('1')
    expect(screen.getByText('Fiabilité').nextElementSibling?.textContent).toBe('Nouveau')
  })

  it('garde le profil utilisable si les statistiques sont indisponibles', async () => {
    vi.spyOn(globalThis, 'fetch').mockImplementation(async (input) => {
      const chemin = new URL((input as Request).url).pathname
      if (chemin === '/api/v1/users/me') return json(profil)
      return json({}, 503)
    })
    render(<Profil />)
    expect(await screen.findByRole('heading', { name: 'Mon profil' })).toBeTruthy()
    await screen.findByText('Laila')
    expect(screen.queryByRole('heading', { name: 'Mes statistiques' })).toBeNull()
  })
})
