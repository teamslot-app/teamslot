import { StyleSheet, Text, View } from 'react-native'

import { couleurs } from '../src/theme/jetons'

// Écran provisoire du squelette (SCRUM-163) : l'accueil réel arrive avec les écrans joueur.
export default function Accueil() {
  return (
    <View style={styles.page}>
      <Text accessibilityRole="header" style={styles.titre}>
        TeamSlot
      </Text>
      <Text style={styles.texte}>Application joueur en préparation.</Text>
    </View>
  )
}

const styles = StyleSheet.create({
  page: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    padding: 24,
    backgroundColor: couleurs.nuit,
  },
  titre: {
    color: couleurs.papier,
    fontSize: 32,
    fontWeight: '800',
  },
  texte: {
    marginTop: 8,
    color: couleurs.sauge,
    fontSize: 16,
  },
})
