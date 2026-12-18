import { describe, expect, it } from 'vitest'
import { lireRetourStripe } from './paiementEnLigne'

describe('retour de Stripe', () => {
  it('lit ?paiement=ok ou annule, ignore le reste', () => {
    expect(lireRetourStripe('?paiement=ok')).toBe('ok')
    expect(lireRetourStripe('?paiement=annule')).toBe('annule')
    expect(lireRetourStripe('?paiement=autre')).toBeNull()
    expect(lireRetourStripe('')).toBeNull()
  })
})
