import { StyleSheet, Text, View } from 'react-native'

import { couleurs, polices } from '../theme/jetons'

/** Message d'erreur annoncé tout de suite par les lecteurs d'écran, avec un repère « ! » : pas la couleur seule. */
export function Alerte({ children }: { children: string }) {
  return (
    <View
      accessible
      accessibilityRole="alert"
      accessibilityLiveRegion="assertive"
      style={styles.ligne}
    >
      <Text accessible={false} importantForAccessibility="no" style={styles.repere}>
        !
      </Text>
      <Text style={styles.texte}>{children}</Text>
    </View>
  )
}

const styles = StyleSheet.create({
  ligne: { flexDirection: 'row', alignItems: 'flex-start', gap: 8 },
  repere: {
    width: 18,
    height: 18,
    marginTop: 2,
    textAlign: 'center',
    color: couleurs.nuit,
    backgroundColor: couleurs.alerte,
    fontFamily: polices.texteGras,
    fontSize: 13,
    lineHeight: 18,
  },
  texte: {
    flex: 1,
    color: couleurs.alerte,
    fontFamily: polices.texteMoyen,
    fontSize: 14,
    lineHeight: 22,
  },
})
