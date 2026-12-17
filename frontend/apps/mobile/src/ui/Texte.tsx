import { StyleSheet, Text, type TextProps } from 'react-native'

import { couleurs, polices } from '../theme/jetons'

/** Texte courant (DM Sans, couleur sauge). La taille suit le réglage d'accessibilité du téléphone. */
export function Texte({ style, ...reste }: TextProps) {
  return <Text style={[styles.texte, style]} {...reste} />
}

/** Titre de page (Manrope extra-gras, couleur papier), annoncé comme titre par les lecteurs d'écran. */
export function Titre({ style, ...reste }: TextProps) {
  return <Text accessibilityRole="header" style={[styles.titre, style]} {...reste} />
}

const styles = StyleSheet.create({
  texte: {
    color: couleurs.sauge,
    fontFamily: polices.texte,
    fontSize: 16,
    lineHeight: 24,
  },
  titre: {
    color: couleurs.papier,
    fontFamily: polices.titre,
    fontSize: 40,
    lineHeight: 44,
    letterSpacing: -0.5,
    textTransform: 'uppercase',
  },
})
