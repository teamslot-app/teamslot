import { useState } from 'react'
import { StyleSheet, View } from 'react-native'

import { couleurs } from '../src/theme/jetons'
import { Alerte } from '../src/ui/Alerte'
import { Bouton } from '../src/ui/Bouton'
import { Champ } from '../src/ui/Champ'
import { EnTetePage } from '../src/ui/EnTetePage'

// Écran provisoire (SCRUM-163) : montre les composants du thème. L'accueil réel arrive avec les écrans joueur.
export default function Accueil() {
  const [appuye, setAppuye] = useState(false)
  return (
    <View style={styles.page}>
      <EnTetePage
        surtitre="Application joueur"
        titre="TeamSlot"
        accroche="Application joueur en préparation."
      />
      <View style={styles.demo}>
        <Champ libelle="Téléphone" keyboardType="phone-pad" autoComplete="tel" />
        <Champ libelle="Mot de passe" motDePasse autoComplete="current-password" />
        {appuye && <Alerte>Démonstration : les écrans arrivent bientôt.</Alerte>}
        <Bouton libelle="Se connecter" onPress={() => setAppuye(true)} />
        <Bouton libelle="S'inscrire" variante="contour" onPress={() => setAppuye(true)} />
      </View>
    </View>
  )
}

const styles = StyleSheet.create({
  page: {
    flex: 1,
    justifyContent: 'center',
    padding: 24,
    backgroundColor: couleurs.nuit,
  },
  demo: { marginTop: 32, gap: 16 },
})
