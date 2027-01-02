import { useEffect, useState } from 'react'
import { api } from '@teamslot/ui/api'

// Photos déjà lues, EN MÉMOIRE seulement (data: URL, autorisée par la CSP). null : pas de photo.
const cache = new Map<string, Promise<string | null>>()

function lirePhoto(id: string): Promise<string | null> {
  let photo = cache.get(id)
  if (!photo) {
    photo = api.identity
      .GET('/api/v1/users/{id}/photo', { params: { path: { id } } })
      .then(({ data, response }) => {
        if (!data && response.status !== 404) cache.delete(id) // panne : on réessaiera
        return data ? `data:image/jpeg;base64,${data.image}` : null
      })
      .catch(() => {
        cache.delete(id)
        return null
      })
    cache.set(id, photo)
  }
  return photo
}

/** Après un ajout ou une suppression de photo. */
export const oublierPhoto = (id: string) => cache.delete(id)

/** Photo d'un joueur ; null tant qu'elle n'est pas lue ou s'il n'en a pas. « version » change : on relit. */
export function usePhoto(id: string | undefined, demander: boolean, version = 0): string | null {
  const [photo, setPhoto] = useState<{ cle: string; url: string | null } | null>(null)
  const cle = id && demander ? `${id}#${version}` : ''
  useEffect(() => {
    if (!id || cle === '') return
    let annule = false
    lirePhoto(id).then((url) => {
      if (!annule) setPhoto({ cle, url })
    })
    return () => {
      annule = true
    }
  }, [id, cle])
  return photo && photo.cle === cle ? photo.url : null
}

const COTE = 512
const POIDS_MAX = 10 * 1024 * 1024
export const TYPES_PHOTO = ['image/jpeg', 'image/png', 'image/webp']

/** Erreur affichable telle quelle. */
export class PhotoRefusee extends Error {}

/**
 * Photo choisie, recadrée en carré et réduite AVANT l'envoi : rapide sur un téléphone, et la position GPS du fichier
 * d'origine ne quitte pas l'appareil. Le serveur refait le contrôle et le recadrage.
 */
export async function preparerPhoto(fichier: File): Promise<string> {
  if (!TYPES_PHOTO.includes(fichier.type)) throw new PhotoRefusee('Choisis une image JPEG, PNG ou WebP.')
  if (fichier.size > POIDS_MAX) throw new PhotoRefusee('Cette image est trop lourde (10 Mo au plus).')
  let image: ImageBitmap
  try {
    image = await createImageBitmap(fichier, { imageOrientation: 'from-image' })
  } catch {
    throw new PhotoRefusee('Cette image est illisible. Essaie avec une autre.')
  }
  const cote = Math.min(image.width, image.height)
  const toile = document.createElement('canvas')
  toile.width = COTE
  toile.height = COTE
  const dessin = toile.getContext('2d')
  if (!dessin) throw new PhotoRefusee('Ton navigateur ne peut pas préparer cette image.')
  dessin.fillStyle = 'white'
  dessin.fillRect(0, 0, COTE, COTE)
  dessin.drawImage(image, (image.width - cote) / 2, (image.height - cote) / 2, cote, cote, 0, 0, COTE, COTE)
  image.close()
  return toile.toDataURL('image/jpeg', 0.85).split(',')[1]
}
