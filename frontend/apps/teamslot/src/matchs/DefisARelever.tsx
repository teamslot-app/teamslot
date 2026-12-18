import { useEffect, useState } from 'react'
import type { MatchComponents, TeamComponents } from '@teamslot/shared'
import { api } from '@teamslot/ui/api'
import { formatHeure, formatJour } from '../format'

type DefiOuvert = MatchComponents['schemas']['OpenChallenge']
type Equipe = TeamComponents['schemas']['Team']
type Action = (operation: () => Promise<Response>, confirmation: string) => Promise<boolean>

type Props = {
  equipes: Equipe[]
  me: string
  occupe: boolean
  agir: Action
  /** Change après chaque action : la liste est relue. */
  essai: number
}

/**
 * SCRUM-168 : défis qu'un capitaine peut relever (GET /matches/challenges) : publics, ou adressés à son équipe.
 * Accepter fait de son équipe l'adversaire. Rien ne s'affiche s'il n'est capitaine d'aucune équipe ou s'il n'y a
 * aucun défi. Le serveur vérifie le rôle de capitaine.
 */
export default function DefisARelever({ equipes, me, occupe, agir, essai }: Props) {
  const [defis, setDefis] = useState<{ defi: DefiOuvert; nom: string }[]>([])
  const capitaine = equipes.filter((t) => t.members?.some((m) => m.userId === me && m.role === 'CAPTAIN'))

  useEffect(() => {
    let annule = false
    api.match
      .GET('/api/v1/matches/challenges')
      .then(async ({ data }) => {
        const liste = await Promise.all(
          (data ?? []).map(async (defi) => {
            const { data: equipe } = await api.team.GET('/api/v1/teams/{id}', { params: { path: { id: defi.teamId } } })
            return { defi, nom: equipe?.name ?? 'Une équipe' }
          }),
        )
        if (!annule) setDefis(liste)
      })
      .catch(() => {
        if (!annule) setDefis([])
      })
    return () => {
      annule = true
    }
  }, [essai])

  if (capitaine.length === 0 || defis.length === 0) return null

  return (
    <section className="space-y-4">
      <h2 className="font-titre text-2xl font-bold text-papier">Défis à relever</h2>
      {defis.map(({ defi, nom }) => {
        // Défi direct : seule l'équipe désignée peut accepter.
        const pourMoi = defi.opponentTeamId ? capitaine.filter((t) => t.id === defi.opponentTeamId) : capitaine
        return (
          <article key={defi.matchId} className="border border-sauge/20 bg-nuit-claire/80 p-5">
            <h3 className="font-semibold text-papier">{nom}</h3>
            <p className="my-2 text-sauge">
              {defi.opponentTeamId ? 'Défie ton équipe' : 'Défi public'} · {formatJour(defi.startsAt)} à{' '}
              {formatHeure(defi.startsAt)}
            </p>
            <div className="flex flex-wrap gap-3">
              {pourMoi.map((t) => (
                <button
                  key={t.id}
                  type="button"
                  disabled={occupe}
                  className="bouton-principal"
                  onClick={() =>
                    void agir(
                      async () =>
                        (
                          await api.match.POST('/api/v1/matches/{id}/challenge/accept', {
                            params: { path: { id: defi.matchId } },
                            body: { teamId: t.id },
                          })
                        ).response,
                      `Défi accepté : ${t.name} jouera contre ${nom}.`,
                    )
                  }
                >
                  {pourMoi.length > 1 ? `Accepter avec ${t.name}` : 'Accepter le défi'}
                </button>
              ))}
            </div>
          </article>
        )
      })}
    </section>
  )
}
