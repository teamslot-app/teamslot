import { Redirect, router } from 'expo-router'
import { StyleSheet, View } from 'react-native'
import { SafeAreaView } from 'react-native-safe-area-context'

import { useEstConnecte } from '../src/auth/useSession'
import { couleurs } from '../src/theme/jetons'
import { Bouton } from '../src/ui/Bouton'
import { EnTetePage } from '../src/ui/EnTetePage'

/** Accueil (non connecté) : une accroche et deux actions, contenu centré verticalement. */
export default function Accueil() {
  const estConnecte = useEstConnecte()
  if (estConnecte) return <Redirect href="/terrains" />
  return (
    <SafeAreaView style={styles.page}>
      <EnTetePage
        surtitre="Application joueur"
        titre="TeamSlot"
        accroche="Réserve ton terrain de foot près de chez toi et trouve des joueurs."
      />
      <View style={styles.actions}>
        <Bouton libelle="S'inscrire" onPress={() => router.push('/inscription')} />
        <Bouton
          libelle="Se connecter"
          variante="contour"
          onPress={() => router.push('/connexion')}
        />
      </View>
    </SafeAreaView>
  )
}

const styles = StyleSheet.create({
  page: { flex: 1, justifyContent: 'center', padding: 24, backgroundColor: couleurs.nuit },
  actions: { marginTop: 32, gap: 16 },
})
