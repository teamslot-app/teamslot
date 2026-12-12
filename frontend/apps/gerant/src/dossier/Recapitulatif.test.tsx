import { afterEach, describe, expect, it } from 'vitest'
import { cleanup, render, screen } from '@testing-library/react'
import { Recapitulatif } from './FormulaireDossier'

const complet = {
  id: 'd1',
  status: 'BROUILLON',
  createdAt: '2026-12-07T10:00:00Z',
  updatedAt: '2026-12-07T10:00:00Z',
  name: 'Five Guéliz',
  address: 'Rue Ibn Aïcha, Marrakech',
  latitude: 31.6295,
  longitude: -8.0089,
  pricePerHour: { amount: 30000, currency: 'MAD' },
  acceptsOnSitePayment: true,
  equipment: [],
  photos: [{ id: 'p1', contentType: 'image/jpeg', sizeBytes: 250_000, position: 0 }],
  patente: { contentType: 'application/pdf', sizeBytes: 120_000, uploadedAt: '2026-12-07T10:00:00Z' },
} as unknown as Parameters<typeof Recapitulatif>[0]['dossier']

afterEach(cleanup)

const valeurDe = (terme: string) => screen.getByText(terme).nextElementSibling

describe('récapitulatif du dossier', () => {
  it('description vide : « Non renseignée (facultatif) », pas « Manquant » (signalé par Laila le 12/12)', () => {
    render(<Recapitulatif dossier={complet} />)
    expect(valeurDe('Description')?.textContent).toBe('Non renseignée (facultatif)')
    expect(valeurDe('Description')?.className).not.toMatch(/alerte/)
    expect(screen.queryByText('Manquant')).toBeNull()
  })

  it('aucune photo : « Manquant », car au moins une photo est obligatoire', () => {
    render(<Recapitulatif dossier={{ ...complet!, photos: [] }} />)
    expect(valeurDe('Photos')?.textContent).toBe('Manquant')
    expect(valeurDe('Photos')?.className).toMatch(/text-alerte/)
  })
})
