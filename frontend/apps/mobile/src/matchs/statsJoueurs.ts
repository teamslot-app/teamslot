// Copie de frontend/apps/teamslot/src/matchs/statsJoueurs.ts : à déplacer dans @teamslot/shared.
import type { ReviewComponents } from '@teamslot/shared'
import { useEffect, useState } from 'react'

import { api } from '../api'

export type StatsJoueur = ReviewComponents['schemas']['PlayerStats']

const MAX_JOUEURS = 20 // limite de GET /players/stats (docs/api/review.yaml)

/**
 * SCRUM-166 : statistiques publiques de plusieurs joueurs, en une seule requête. Vide si review-service est absent
 * ou en panne : la page du match reste utilisable, sans cette ligne.
 */
export function useStatsJoueurs(userIds: string[]): Map<string, StatsJoueur> {
  const [stats, setStats] = useState<Map<string, StatsJoueur>>(() => new Map())
  const cle = [...new Set(userIds)].sort().slice(0, MAX_JOUEURS).join(',')
  useEffect(() => {
    if (cle === '') return
    let actif = true
    api()
      .review.GET('/api/v1/players/stats', {
        params: { query: { userIds: cle.split(',') } },
        // Le contrat attend une seule liste séparée par des virgules (explode: false).
        querySerializer: { array: { style: 'form', explode: false } },
      })
      .then(({ data }) => {
        if (actif && data?.items) setStats(new Map(data.items.map((s) => [s.userId, s])))
      })
      .catch(() => undefined)
    return () => {
      actif = false
    }
  }, [cle])
  return stats
}

/** « 12 matchs · 7 victoires · MVP 2 fois · fiabilité 95 % ». Le score n'existe qu'à partir de 3 matchs. */
export function resumeStats(s: StatsJoueur): string {
  if (s.matchesPlayed === 0 && s.reliabilityScore == null) return 'nouveau joueur'
  const pluriel = (n: number, mot: string) => `${n} ${mot}${n > 1 ? 's' : ''}`
  return [
    pluriel(s.matchesPlayed, 'match'),
    pluriel(s.wins, 'victoire'),
    s.mvpCount > 0 ? `MVP ${s.mvpCount} fois` : null,
    s.reliabilityScore == null
      ? 'fiabilité pas encore connue'
      : `fiabilité ${s.reliabilityScore} %`,
  ]
    .filter(Boolean)
    .join(' · ')
}
