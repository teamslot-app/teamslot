import { ActivityIndicator, StyleSheet, View } from 'react-native'

import { couleurs } from '../theme/jetons'
import { Texte } from './Texte'

/** Indicateur de chargement centré, avec un texte (pas seulement une animation). */
export function Chargement({ texte = 'Chargement…' }: { texte?: string }) {
  return (
    <View accessibilityRole="progressbar" accessibilityLabel={texte} style={styles.page}>
      <ActivityIndicator color={couleurs.citron} size="large" />
      <Texte>{texte}</Texte>
    </View>
  )
}

const styles = StyleSheet.create({
  page: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 16 },
})
