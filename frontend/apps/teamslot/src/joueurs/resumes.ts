import { useEffect, useState } from 'react'
import type { IdentityComponents } from '@teamslot/shared'
import { api } from '@teamslot/ui/api'

export type Joueur = IdentityComponents['schemas']['UserSummary']

const MAX_JOUEURS = 20 // limite de GET /users/summaries

/** Surnom de joueurs connus par leur identifiant. Vide si la lecture échoue : on garde « Joueur avec compte ». */
export function useResumes(ids: string[]): Map<string, Joueur> {
  const [joueurs, setJoueurs] = useState<Map<string, Joueur>>(() => new Map())
  const cle = [...new Set(ids)].sort().slice(0, MAX_JOUEURS).join(',')
  useEffect(() => {
    if (cle === '') return
    let annule = false
    api.identity
      .GET('/api/v1/users/summaries', {
        params: { query: { ids: cle.split(',') } },
        querySerializer: { array: { style: 'form', explode: false } },
      })
      .then(({ data }) => {
        if (!annule && Array.isArray(data)) setJoueurs(new Map(data.map((j) => [j.id, j])))
      })
      .catch(() => undefined)
    return () => {
      annule = true
    }
  }, [cle])
  return joueurs
}
