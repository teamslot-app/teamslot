import { Pressable, ScrollView, StyleSheet, Text } from 'react-native'

import { couleurs, hauteurs, polices } from '../theme/jetons'

type Props<T> = {
  /** Lu par les lecteurs d'écran avant les choix. */
  libelle: string
  options: readonly { valeur: T; texte: string }[]
  /** null : aucun choix de la liste (par exemple, ma position à la place d'une ville). */
  valeur: T | null
  surChoix: (valeur: T) => void
}

/** Un choix parmi plusieurs, sur une ligne qui défile. Le choix courant est rempli de citron et annoncé. */
export function Choix<T extends string | number>({ libelle, options, valeur, surChoix }: Props<T>) {
  return (
    <ScrollView
      horizontal
      showsHorizontalScrollIndicator={false}
      accessibilityRole="radiogroup"
      accessibilityLabel={libelle}
      contentContainerStyle={styles.rangee}
    >
      {options.map((o) => {
        const actif = o.valeur === valeur
        return (
          <Pressable
            key={o.valeur}
            accessibilityRole="radio"
            accessibilityState={{ checked: actif }}
            onPress={() => surChoix(o.valeur)}
            style={[styles.option, actif && styles.active]}
          >
            <Text style={[styles.texte, actif && styles.texteActif]}>{o.texte}</Text>
          </Pressable>
        )
      })}
    </ScrollView>
  )
}

const styles = StyleSheet.create({
  rangee: { gap: 8 },
  option: {
    minHeight: hauteurs.champ,
    justifyContent: 'center',
    paddingHorizontal: 16,
    borderWidth: 1,
    borderColor: couleurs.ligne,
  },
  active: { backgroundColor: couleurs.citron, borderColor: couleurs.citron },
  texte: { color: couleurs.papier, fontFamily: polices.texteGras, fontSize: 15 },
  texteActif: { color: couleurs.encre },
})
