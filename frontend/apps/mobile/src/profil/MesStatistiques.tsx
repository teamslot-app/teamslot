import type { ReviewComponents } from '@teamslot/shared'
import { useEffect, useState } from 'react'
import { StyleSheet, Text, View } from 'react-native'

import { api } from '../api'
import { couleurs, polices } from '../theme/jetons'
import { Texte } from '../ui/Texte'

type Stats = ReviewComponents['schemas']['MyPlayerStats']

/**
 * Mes statistiques (SCRUM-166), comme le web (pages/Profil.tsx). Rien ne s'affiche si review-service est absent ou
 * en panne : le profil reste utilisable.
 */
export function MesStatistiques() {
  const [stats, setStats] = useState<Stats | null>(null)

  useEffect(() => {
    let actif = true
    api()
      .review.GET('/api/v1/players/me/stats')
      .then(({ data }) => {
        if (actif) setStats(data ?? null)
      })
      .catch(() => undefined)
    return () => {
      actif = false
    }
  }, [])

  if (!stats) return null

  const lignes: [string, string | number][] = [
    ['Matchs joués', stats.matchesPlayed],
    ['Victoires', stats.wins],
    ['Élu MVP', stats.mvpCount],
    ['Fiabilité', stats.reliabilityScore == null ? 'Nouveau' : `${stats.reliabilityScore} %`],
    ['Absences', stats.noShowCount],
  ]

  return (
    <View style={styles.bloc}>
      <Text accessibilityRole="header" style={styles.titre}>
        Mes statistiques
      </Text>
      <View style={styles.grille}>
        {lignes.map(([libelle, valeur]) => (
          <View
            key={libelle}
            accessible
            accessibilityLabel={`${libelle} : ${valeur}`}
            style={styles.case}
          >
            <Text style={styles.libelle}>{libelle}</Text>
            <Text style={styles.valeur}>{valeur}</Text>
          </View>
        ))}
      </View>
      <Texte style={styles.petit}>
        Les autres joueurs voient tes matchs, tes victoires, tes titres de MVP et ta fiabilité,
        jamais le détail de tes absences. La fiabilité apparaît après 3 matchs.
      </Texte>
    </View>
  )
}

const styles = StyleSheet.create({
  bloc: {
    marginTop: 32,
    gap: 14,
    paddingTop: 24,
    borderTopWidth: 1,
    borderTopColor: couleurs.nuitClaire,
  },
  titre: {
    color: couleurs.citron,
    fontFamily: polices.texteGras,
    fontSize: 13,
    letterSpacing: 2.6,
    textTransform: 'uppercase',
  },
  grille: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
  case: {
    flexGrow: 1,
    flexBasis: '45%',
    padding: 14,
    gap: 6,
    borderWidth: 1,
    borderColor: couleurs.ligne,
    backgroundColor: couleurs.surface,
  },
  libelle: { color: couleurs.sauge, fontFamily: polices.texte, fontSize: 13 },
  valeur: { color: couleurs.papier, fontFamily: polices.titre, fontSize: 28 },
  petit: { fontSize: 14, lineHeight: 20 },
})
