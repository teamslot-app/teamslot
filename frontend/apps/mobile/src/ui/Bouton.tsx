import { Pressable, StyleSheet, Text } from 'react-native'

import { couleurs, hauteurs, polices, rayons } from '../theme/jetons'

type Props = {
  libelle: string
  onPress: () => void
  /** « plein » : action principale citron ; « contour » : action secondaire (.bouton-contour du web). */
  variante?: 'plein' | 'contour'
  desactive?: boolean
}

/** Bouton de marque, 56 pt de haut pour le doigt. Pressé : citron vif (plein) ou rempli de citron (contour). */
export function Bouton({ libelle, onPress, variante = 'plein', desactive = false }: Props) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ disabled: desactive }}
      disabled={desactive}
      onPress={onPress}
      style={({ pressed }) => [
        styles.base,
        variante === 'plein' ? styles.plein : styles.contour,
        pressed && (variante === 'plein' ? styles.pleinPresse : styles.contourPresse),
        desactive && styles.desactive,
      ]}
    >
      {({ pressed }) => (
        <Text
          style={[
            styles.libelle,
            { color: variante === 'plein' || pressed ? couleurs.encre : couleurs.citron },
          ]}
        >
          {libelle}
        </Text>
      )}
    </Pressable>
  )
}

const styles = StyleSheet.create({
  base: {
    minHeight: hauteurs.bouton,
    paddingHorizontal: 24,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: rayons.bouton,
  },
  plein: { backgroundColor: couleurs.citron },
  pleinPresse: { backgroundColor: couleurs.citronVif },
  contour: { borderWidth: 2, borderColor: couleurs.citron },
  contourPresse: { backgroundColor: couleurs.citron },
  desactive: { opacity: 0.5 },
  libelle: { fontFamily: polices.texteGras, fontSize: 16 },
})
