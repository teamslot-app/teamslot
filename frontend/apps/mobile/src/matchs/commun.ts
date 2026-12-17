// Copie de frontend/apps/teamslot/src/matchs/commun.ts (SCRUM-163) : à déplacer dans @teamslot/shared.
import type { MatchComponents } from '@teamslot/shared'
import { useEffect, useState } from 'react'

import { listerTerrains } from '../terrains/donnees'

export type Match = MatchComponents['schemas']['Match']

export const INDISPONIBLE = 'Service momentanément indisponible. Réessaie dans un instant.'

/** Statut écrit en toutes lettres : il ne repose jamais sur la couleur seule. */
export const STATUTS: Record<Match['status'], string> = {
  PENDING_PAYMENT: 'En attente de paiement',
  CONFIRMED: 'Confirmé',
  IN_PROGRESS: 'En cours',
  PLAYED: 'Joué',
  CLOSED: 'Terminé',
  CANCELLED: 'Annulé',
  NO_SHOW: 'Absence',
  DISPUTED: 'Contesté',
}

/** Les messages d'erreur du serveur sont en français et n'écrivent jamais la valeur envoyée. */
export function messageServeur(statut: number, erreur: unknown): string {
  const detail = (erreur as { detail?: unknown } | null | undefined)?.detail
  if (statut > 0 && statut < 500 && typeof detail === 'string' && detail.trim() !== '')
    return detail
  return statut === 0 || statut >= 500 ? INDISPONIBLE : 'Action impossible.'
}

/**
 * Nom des terrains par identifiant, pour afficher « Five Guéliz » au lieu d'un identifiant. Le contrat n'a pas de
 * GET /venues/{id} : on lit la liste (déjà en cache si l'écran Terrains a été ouvert). Vide si elle échoue.
 */
export function useNomsTerrains(): Map<string, string> {
  const [noms, setNoms] = useState<Map<string, string>>(() => new Map())
  useEffect(() => {
    let actif = true
    listerTerrains().then((liste) => {
      if (actif && liste) setNoms(new Map(liste.map((t) => [t.id, t.name])))
    })
    return () => {
      actif = false
    }
  }, [])
  return noms
}
