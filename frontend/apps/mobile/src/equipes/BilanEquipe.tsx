import type { ReviewComponents } from '@teamslot/shared'
import { useEffect, useState } from 'react'
import { StyleSheet, Text, View } from 'react-native'

import { api } from '../api'
import { couleurs, polices } from '../theme/jetons'
import { Texte } from '../ui/Texte'

type TeamStats = ReviewComponents['schemas']['TeamStats']

/**
 * Bilan d'une équipe dans ses matchs entre équipes (SCRUM-169), comme le web (pages/Equipes.tsx, BilanEquipe).
 * Rien ne s'affiche si review-service ne répond pas.
 */
export function BilanEquipe({ teamId }: { teamId: string }) {
  const [bilan, setBilan] = useState<TeamStats | null>(null)

  useEffect(() => {
    let actif = true
    api()
      .review.GET('/api/v1/team-stats/{teamId}', { params: { path: { teamId } } })
      .then(({ data }) => {
        if (actif && data) setBilan(data)
      })
      .catch(() => undefined)
    return () => {
      actif = false
    }
  }, [teamId])

  if (!bilan) return null
  if (!bilan.matchesPlayed) return <Texte>Pas encore de match contre une autre équipe.</Texte>
  const cases: [string, number][] = [
    ['Matchs', bilan.matchesPlayed],
    ['Victoires', bilan.wins],
    ['Nuls', bilan.draws],
    ['Défaites', bilan.losses],
    ['Buts pour', bilan.goalsFor],
    ['Buts contre', bilan.goalsAgainst],
  ]
  return (
    <View style={styles.grille} accessibilityLabel="Bilan de l’équipe">
      {cases.map(([libelle, valeur]) => (
        <View key={libelle} style={styles.case}>
          <Text style={styles.valeur}>{valeur}</Text>
          <Text style={styles.libelle}>{libelle}</Text>
        </View>
      ))}
    </View>
  )
}

const styles = StyleSheet.create({
  grille: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  case: {
    minWidth: 90,
    flexGrow: 1,
    alignItems: 'center',
    paddingVertical: 8,
    borderWidth: 1,
    borderColor: couleurs.sauge,
  },
  valeur: { color: couleurs.papier, fontFamily: polices.titre, fontSize: 22 },
  libelle: { color: couleurs.sauge, fontFamily: polices.texte, fontSize: 12 },
})
