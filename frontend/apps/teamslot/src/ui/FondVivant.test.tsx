import { afterEach, describe, expect, it, vi } from 'vitest'
import { cleanup, render } from '@testing-library/react'
import FondVivant from '@teamslot/ui/ui/FondVivant'

afterEach(() => {
  cleanup()
  vi.restoreAllMocks()
})

describe('fond animé', () => {
  it('sans WebGL (vieux navigateur) : un canvas décoratif, caché aux lecteurs d’écran, et aucune erreur', () => {
    const erreurs = vi.spyOn(console, 'error')
    const { container } = render(<FondVivant />)
    const canvas = container.querySelector('canvas')
    expect(canvas?.getAttribute('aria-hidden')).toBe('true')
    expect(canvas?.className).toMatch(/pointer-events-none/)
    expect(erreurs).not.toHaveBeenCalled()
  })
})
