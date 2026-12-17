import { StyleSheet, Text, View } from 'react-native'

import { couleurs, polices } from '../theme/jetons'

/** Message de réussite, annoncé poliment par les lecteurs d'écran, avec un repère « ✓ » : pas la couleur seule. */
export function Info({ children }: { children: string }) {
  return (
    <View accessible accessibilityLiveRegion="polite" style={styles.ligne}>
      <Text accessible={false} importantForAccessibility="no" style={styles.repere}>
        ✓
      </Text>
      <Text style={styles.texte}>{children}</Text>
    </View>
  )
}

const styles = StyleSheet.create({
  ligne: { flexDirection: 'row', alignItems: 'flex-start', gap: 8 },
  repere: { color: couleurs.craie, fontFamily: polices.texteGras, fontSize: 14, lineHeight: 22 },
  texte: {
    flex: 1,
    color: couleurs.craie,
    fontFamily: polices.texteMoyen,
    fontSize: 14,
    lineHeight: 22,
  },
})
