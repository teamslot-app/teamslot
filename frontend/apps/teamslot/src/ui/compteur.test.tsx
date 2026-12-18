import { afterEach, describe, expect, it, vi } from 'vitest'
import { cleanup, render, screen, waitFor } from '@testing-library/react'
import { decouper } from '@teamslot/ui/ui/compteur'
import { Chiffre } from '@teamslot/ui/ui/EnTetePage'

afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
})

const media = (reduire: boolean) =>
  vi.stubGlobal('matchMedia', (requete: string) => ({ matches: reduire && requete.includes('reduce'), media: requete }))

describe('chiffres qui défilent', () => {
  it.each([
    ['3', { nombre: 3, suffixe: '' }],
    ['100 MAD', { nombre: 100, suffixe: ' MAD' }],
    ['3/10', { nombre: 3, suffixe: '/10' }],
    ['18:00', null],
    ['150,50 MAD', null],
    ['Oui', null],
  ])('« %s » se découpe en %o', (valeur, attendu) => {
    expect(decouper(valeur)).toEqual(attendu)
  })

  it('défile de 0 à la valeur, la valeur finale restant lisible par les lecteurs d’écran', async () => {
    media(false)
    render(<Chiffre valeur="3/10" legende="joueurs inscrits" />)
    const valeur = screen.getByText('joueurs inscrits').previousElementSibling!
    expect(valeur.querySelector('[aria-hidden="true"]')?.textContent).toBe('0/10')
    expect(valeur.querySelector('.sr-only')?.textContent).toBe('3/10')
    // jamais de valeur hors de [0, 3] pendant le défilement (un horodatage d'image antérieur au départ ne doit rien casser)
    const vues: string[] = []
    const observateur = new MutationObserver(() => vues.push(valeur.querySelector('[aria-hidden="true"]')?.textContent ?? ''))
    observateur.observe(valeur, { subtree: true, characterData: true, childList: true })
    await waitFor(() => expect(valeur.textContent).toBe('3/10'), { timeout: 2000 })
    observateur.disconnect()
    for (const vue of vues.filter(Boolean)) expect(vue).toMatch(/^[0-3]\/10$/)
    expect(valeur.querySelector('[aria-hidden="true"]')).toBeNull()
  })

  it('horodatage des images en retard sur l’horloge : aucun chiffre négatif (cas vu sur une machine lente)', async () => {
    media(false)
    // le navigateur peut donner à requestAnimationFrame un horodatage antérieur au moment de l'appel
    vi.stubGlobal('requestAnimationFrame', (cb: FrameRequestCallback) =>
      setTimeout(() => cb(performance.now() - 500), 16) as unknown as number,
    )
    vi.stubGlobal('cancelAnimationFrame', (id: number) => clearTimeout(id))
    render(<Chiffre valeur="3/10" legende="joueurs inscrits" />)
    const valeur = screen.getByText('joueurs inscrits').previousElementSibling!
    const vues: string[] = []
    const observateur = new MutationObserver(() => vues.push(valeur.querySelector('[aria-hidden="true"]')?.textContent ?? ''))
    observateur.observe(valeur, { subtree: true, characterData: true, childList: true })
    await waitFor(() => expect(valeur.textContent).toBe('3/10'), { timeout: 3000 })
    observateur.disconnect()
    for (const vue of vues.filter(Boolean)) expect(vue).toMatch(/^[0-3]\/10$/)
  })

  it('« réduire les animations » : la valeur finale tout de suite, sans défilement', () => {
    media(true)
    render(<Chiffre valeur="100 MAD" legende="par heure" />)
    expect(screen.getByText('par heure').previousElementSibling?.textContent).toBe('100 MAD')
  })
})
