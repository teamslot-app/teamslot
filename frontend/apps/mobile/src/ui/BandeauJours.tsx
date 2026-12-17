import { Pressable, ScrollView, StyleSheet, Text } from 'react-native'

import { joursSuivants } from '../format'
import { couleurs, polices } from '../theme/jetons'

/** Jours proposés. Le web ajoute un champ Date pour aller plus loin ; ici on fait défiler deux semaines. */
const NB_JOURS = 14

type Props = {
  /** Premier jour proposé (AAAA-MM-JJ) : aujourd'hui à Marrakech. */
  aujourdhui: string
  date: string
  surChoix: (date: string) => void
  /** Nom de la zone, lu par les lecteurs d'écran. */
  libelle?: string
}

/** Choix du jour, style « tableau d'affichage » du web : une rangée de jours qui défile, le jour choisi en citron. */
export function BandeauJours({ aujourdhui, date, surChoix, libelle = 'Jour du match' }: Props) {
  return (
    <ScrollView
      horizontal
      showsHorizontalScrollIndicator={false}
      contentContainerStyle={styles.rangee}
      accessibilityLabel={libelle}
    >
      {joursSuivants(aujourdhui, NB_JOURS).map((j) => {
        const actif = j.date === date
        return (
          <Pressable
            key={j.date}
            accessibilityRole="button"
            accessibilityLabel={j.long}
            accessibilityState={{ selected: actif }}
            onPress={() => surChoix(j.date)}
            style={[styles.jour, actif && styles.jourActif]}
          >
            <Text style={[styles.nom, actif && styles.actif]}>{j.jour}</Text>
            <Text style={[styles.numero, actif && styles.actif]}>{j.numero}</Text>
          </Pressable>
        )
      })}
    </ScrollView>
  )
}

const styles = StyleSheet.create({
  rangee: { gap: 4, paddingVertical: 4 },
  jour: {
    minWidth: 60,
    minHeight: 64,
    paddingHorizontal: 10,
    alignItems: 'center',
    justifyContent: 'center',
    borderBottomWidth: 2,
    borderBottomColor: couleurs.nuitClaire,
  },
  jourActif: { borderBottomColor: couleurs.citron, backgroundColor: couleurs.nuitClaire },
  nom: {
    color: couleurs.sauge,
    fontFamily: polices.texteGras,
    fontSize: 12,
    letterSpacing: 1.5,
    textTransform: 'uppercase',
  },
  numero: { color: couleurs.sauge, fontFamily: polices.titre, fontSize: 24 },
  actif: { color: couleurs.citron },
})
