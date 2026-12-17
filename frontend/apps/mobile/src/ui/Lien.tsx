import { Pressable, StyleSheet, Text } from 'react-native'

import { couleurs, polices } from '../theme/jetons'

/** Lien secondaire (.lien-secondaire du web) : texte papier souligné de citron, 44 pt de haut pour le doigt. */
export function Lien({
  libelle,
  onPress,
  desactive = false,
}: {
  libelle: string
  onPress: () => void
  desactive?: boolean
}) {
  return (
    <Pressable
      accessibilityRole="link"
      accessibilityState={{ disabled: desactive }}
      disabled={desactive}
      onPress={onPress}
      style={styles.zone}
    >
      <Text style={[styles.texte, desactive && styles.desactive]}>{libelle}</Text>
    </Pressable>
  )
}

const styles = StyleSheet.create({
  zone: { minHeight: 44, justifyContent: 'center', alignSelf: 'flex-start' },
  texte: {
    color: couleurs.papier,
    fontFamily: polices.texteGras,
    fontSize: 15,
    textDecorationLine: 'underline',
    textDecorationColor: couleurs.citron,
  },
  desactive: { color: couleurs.sauge, textDecorationLine: 'none' },
})
