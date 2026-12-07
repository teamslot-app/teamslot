import { describe, expect, it } from 'vitest'
import { arrondi, versPixel, versPoint } from './projection'
import { centimes, coordonnee, enDirhams, etapeDesManques, refusFichier, TAILLE_MAX, TYPES_PHOTO } from './regles'

const fichier = (nom: string, type: string, taille: number) => new File([new Uint8Array(taille)], nom, { type })

describe('règles du dossier (SCRUM-146)', () => {
  it('prix en dirhams vers des centimes, comme Money.amount du contrat', () => {
    expect(centimes('300')).toBe(30000)
    expect(centimes('250,50')).toBe(25050)
    expect(centimes(' 99.9 ')).toBe(9990)
    expect(centimes('0')).toBe(0)
    for (const faux of ['', '-5', '12,345', 'abc', '1e3']) expect(centimes(faux)).toBeNull()
  })

  it('centimes vers la saisie, aller-retour sans perte', () => {
    expect(enDirhams(30000)).toBe('300')
    expect(enDirhams(25050)).toBe('250,50')
    expect(enDirhams(undefined)).toBe('')
    expect(centimes(enDirhams(25050))).toBe(25050)
  })

  it('coordonnées : bornes du contrat (latitude ±90, longitude ±180)', () => {
    expect(coordonnee('31,6295', 90)).toBe(31.6295)
    expect(coordonnee('-8.0089', 180)).toBe(-8.0089)
    expect(coordonnee('91', 90)).toBeNull()
    expect(coordonnee('abc', 180)).toBeNull()
  })

  it('fichier refusé avant l’envoi : mauvais type, plus de 5 Mo ou vide', () => {
    expect(refusFichier(fichier('terrain.jpg', 'image/jpeg', 1000), TYPES_PHOTO, 'une photo')).toBeNull()
    expect(refusFichier(fichier('terrain.gif', 'image/gif', 1000), TYPES_PHOTO, 'une photo')).toMatch(/n'est pas/)
    expect(refusFichier(fichier('gros.jpg', 'image/jpeg', TAILLE_MAX + 1), TYPES_PHOTO, 'une photo')).toMatch(/5 Mo/)
    expect(refusFichier(fichier('vide.jpg', 'image/jpeg', 0), TYPES_PHOTO, 'une photo')).toMatch(/vide/)
  })

  it('ce qui manque à l’envoi (409 application-incomplete) renvoie à la première étape concernée', () => {
    expect(etapeDesManques(['patente', 'adresse'])).toBe(1)
    expect(etapeDesManques(['au moins une photo'])).toBe(2)
    expect(etapeDesManques(['prix par heure', 'patente'])).toBe(0)
    expect(etapeDesManques(['inconnu'])).toBe(4)
  })
})

describe('projection des tuiles OpenStreetMap', () => {
  it('le point (0, 0) est au centre du monde', () => {
    expect(versPixel({ latitude: 0, longitude: 0 }, 0)).toEqual({ x: 128, y: 128 })
  })

  it('aller-retour pixel ↔ position sans perte (Marrakech, zoom 16)', () => {
    const marrakech = { latitude: 31.6295, longitude: -8.0089 }
    const retour = versPoint(versPixel(marrakech, 16), 16)
    expect(arrondi(retour.latitude)).toBe(marrakech.latitude)
    expect(arrondi(retour.longitude)).toBe(marrakech.longitude)
  })
})
