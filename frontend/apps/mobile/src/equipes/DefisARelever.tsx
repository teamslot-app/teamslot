import type { MatchComponents } from '@teamslot/shared'
import { useEffect, useState } from 'react'
import { StyleSheet, Text, View } from 'react-native'

import { api } from '../api'
import { formatHeure, formatJour } from '../format'
import { couleurs, polices } from '../theme/jetons'
import { Bouton } from '../ui/Bouton'
import { Texte } from '../ui/Texte'
import type { Equipe } from './donnees'

type DefiOuvert = MatchComponents['schemas']['OpenChallenge']
type Agir = (operation: () => Promise<Response>, confirmation: string) => Promise<boolean>

type Props = {
  equipes: Equipe[]
  moi: string
  occupe: boolean
  agir: Agir
  /** Change après chaque action : la liste est relue. */
  essai: number
}

/**
 * Défis qu'un capitaine peut relever (SCRUM-168), comme le web (matchs/DefisARelever.tsx) : publics ou adressés à
 * son équipe. Rien ne s'affiche s'il n'est capitaine d'aucune équipe ou s'il n'y a aucun défi.
 */
export function DefisARelever({ equipes, moi, occupe, agir, essai }: Props) {
  const [defis, setDefis] = useState<{ defi: DefiOuvert; nom: string }[]>([])
  const capitaine = equipes.filter((t) =>
    t.members?.some((m) => m.userId === moi && m.role === 'CAPTAIN'),
  )

  useEffect(() => {
    let actif = true
    const client = api()
    client.match
      .GET('/api/v1/matches/challenges')
      .then(async ({ data }) => {
        const liste = await Promise.all(
          (data ?? []).map(async (defi) => {
            const { data: equipe } = await client.team.GET('/api/v1/teams/{id}', {
              params: { path: { id: defi.teamId } },
            })
            return { defi, nom: equipe?.name ?? 'Une équipe' }
          }),
        )
        if (actif) setDefis(liste)
      })
      .catch(() => {
        if (actif) setDefis([])
      })
    return () => {
      actif = false
    }
  }, [essai])

  if (capitaine.length === 0 || defis.length === 0) return null

  return (
    <View style={styles.bloc}>
      <Text accessibilityRole="header" style={styles.titre}>
        Défis à relever
      </Text>
      {defis.map(({ defi, nom }) => {
        // Défi direct : seule l'équipe désignée peut accepter.
        const pourMoi = defi.opponentTeamId
          ? capitaine.filter((t) => t.id === defi.opponentTeamId)
          : capitaine
        return (
          <View key={defi.matchId} style={styles.carte}>
            <Text style={styles.nom}>{nom}</Text>
            <Texte>
              {defi.opponentTeamId ? 'Défie ton équipe' : 'Défi public'} ·{' '}
              {formatJour(defi.startsAt)} à {formatHeure(defi.startsAt)}
            </Texte>
            {pourMoi.map((t) => (
              <Bouton
                key={t.id}
                libelle={pourMoi.length > 1 ? `Accepter avec ${t.name}` : 'Accepter le défi'}
                desactive={occupe}
                onPress={() =>
                  void agir(
                    async () =>
                      (
                        await api().match.POST('/api/v1/matches/{id}/challenge/accept', {
                          params: { path: { id: defi.matchId } },
                          body: { teamId: t.id },
                        })
                      ).response,
                    `Défi accepté : ${t.name} jouera contre ${nom}.`,
                  )
                }
              />
            ))}
          </View>
        )
      })}
    </View>
  )
}

const styles = StyleSheet.create({
  bloc: { marginTop: 28, gap: 12 },
  titre: {
    color: couleurs.citron,
    fontFamily: polices.texteGras,
    fontSize: 13,
    letterSpacing: 2.6,
    textTransform: 'uppercase',
  },
  carte: {
    gap: 10,
    padding: 18,
    borderWidth: 1,
    borderColor: couleurs.ligne,
    borderRadius: 13,
    backgroundColor: couleurs.surface,
  },
  nom: { color: couleurs.papier, fontFamily: polices.texteGras, fontSize: 16 },
})
