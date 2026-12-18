import type { IdentityComponents, TeamComponents } from '@teamslot/shared'

import { api } from '../api'

export type Equipe = TeamComponents['schemas']['Team']
export type Invitation = TeamComponents['schemas']['Invitation']
export type Joueur = IdentityComponents['schemas']['UserSummary']
export type Donnees = {
  equipes: Equipe[]
  invitations: Invitation[]
  /** Nom de chaque équipe citée, même celles dont je ne suis pas membre (invitations reçues). */
  noms: Record<string, string>
  moi: string
}

export const ROLES = {
  CAPTAIN: 'Capitaine',
  VICE_CAPTAIN: 'Vice-capitaine',
  MEMBER: 'Membre',
} as const

/** Mes équipes, mes invitations et mon id, comme le web (pages/Equipes.tsx). null : lecture impossible. */
export async function chargerEquipes(): Promise<Donnees | null> {
  try {
    const client = api()
    const [equipes, invitations, profil] = await Promise.all([
      client.team.GET('/api/v1/teams'),
      client.team.GET('/api/v1/invitations'),
      client.identity.GET('/api/v1/users/me'),
    ])
    if (!equipes.data || !invitations.data || !profil.data) return null
    const noms: Record<string, string> = Object.fromEntries(equipes.data.map((e) => [e.id, e.name]))
    await Promise.all(
      [...new Set(invitations.data.map((i) => i.teamId))]
        .filter((id) => !noms[id])
        .map(async (id) => {
          const { data } = await client.team.GET('/api/v1/teams/{id}', {
            params: { path: { id } },
          })
          if (data) noms[id] = data.name
        }),
    )
    return { equipes: equipes.data, invitations: invitations.data, noms, moi: profil.data.id }
  } catch {
    return null
  }
}

/** Message d'erreur d'une action d'équipe, d'après le statut HTTP. */
export function messageEquipe(statut: number): string {
  if (statut === 403) return 'Cette action est réservée au joueur autorisé.'
  if (statut === 409) return 'Cette invitation ou équipe a déjà changé. Actualise la liste.'
  return 'Action impossible pour le moment.'
}
