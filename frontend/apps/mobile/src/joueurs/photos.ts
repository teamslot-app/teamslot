// Lecture copiée de frontend/apps/teamslot/src/joueurs/photos.ts : à déplacer dans @teamslot/shared.
import { useEffect, useState } from 'react'

import { api } from '../api'

// Photos déjà lues, EN MÉMOIRE seulement. null : pas de photo.
const cache = new Map<string, Promise<string | null>>()

function lirePhoto(id: string): Promise<string | null> {
  let photo = cache.get(id)
  if (!photo) {
    photo = api()
      .identity.GET('/api/v1/users/{id}/photo', { params: { path: { id } } })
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
